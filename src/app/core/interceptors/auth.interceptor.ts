import {HttpErrorResponse, HttpInterceptorFn} from '@angular/common/http';
import {inject} from '@angular/core';
import {catchError, from, switchMap, throwError} from 'rxjs';
import {AuthService} from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);

  const isProtectedApi =
    req.url.startsWith('/api/plants') ||
    req.url.startsWith('/api/calendar') ||
    req.url === '/api/auth/me';

  if (!isProtectedApi) {
    return next(req);
  }

  const token = auth.accessToken();
  const authedReq = token
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      })
    : req;

  return next(authedReq).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        return from(auth.tryRefreshToken()).pipe(
          switchMap((newToken) => {
            if (newToken) {
              const retryReq = req.clone({
                setHeaders: {
                  Authorization: `Bearer ${newToken}`,
                },
              });
              return next(retryReq);
            }
            auth.handleUnauthorized();
            return throwError(() => error);
          }),
        );
      }
      return throwError(() => error);
    }),
  );
};
