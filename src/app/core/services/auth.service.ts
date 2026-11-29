import {isPlatformBrowser} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import {Router} from '@angular/router';
import {firstValueFrom} from 'rxjs';
import {
  AuthSessionResponse,
  AuthStatusResponse,
  AuthUser,
} from '../../domain/models/auth.model';

interface RegisterResponse extends Partial<AuthSessionResponse> {
  needsEmailConfirmation?: boolean;
  message?: string;
}

@Injectable({providedIn: 'root'})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _user = signal<AuthUser | null>(null);
  private readonly _accessToken = signal<string | null>(null);
  private readonly _refreshToken = signal<string | null>(null);
  private readonly _supabaseConfigured = signal<boolean>(true);
  private readonly _callbackUrl = signal<string>('');
  private readonly _busy = signal<boolean>(false);
  private readonly _error = signal<string | null>(null);
  private readonly _infoMessage = signal<string | null>(null);

  private pendingCodeVerifier: string | null = null;
  private refreshTimerId: number | null = null;
  private refreshInFlight: Promise<string | null> | null = null;

  readonly user = this._user.asReadonly();
  readonly accessToken = this._accessToken.asReadonly();
  readonly supabaseConfigured = this._supabaseConfigured.asReadonly();
  readonly callbackUrl = this._callbackUrl.asReadonly();
  readonly busy = this._busy.asReadonly();
  readonly error = this._error.asReadonly();
  readonly infoMessage = this._infoMessage.asReadonly();

  readonly isAuthenticated = computed(() =>
    Boolean(this._user() && this._accessToken()),
  );

  readonly displayName = computed(() => {
    const u = this._user();
    if (!u) return '';
    return u.name || u.email.split('@')[0] || u.email;
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      void this.loadStatus();

      const onMessage = (event: MessageEvent): void => {
        if (event.origin !== window.location.origin) return;
        const data = event.data as
          | {
              type?: string;
              code?: string | null;
              hash?: string | null;
              error?: string | null;
            }
          | undefined;
        if (!data || data.type !== 'MIMO_SUPABASE_OAUTH') return;
        void this.handleOAuthCallbackMessage(data);
      };

      window.addEventListener('message', onMessage);
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('message', onMessage);
        this.clearRefreshTimer();
      });
    }
  }

  clearMessages(): void {
    this._error.set(null);
    this._infoMessage.set(null);
  }

  async loadStatus(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const origin = encodeURIComponent(window.location.origin);
      const status = await firstValueFrom(
        this.http.get<AuthStatusResponse>(`/api/auth/status?origin=${origin}`),
      );
      this._supabaseConfigured.set(status.configured);
      this._callbackUrl.set(status.callbackUrl);
    } catch {
      // Keep default status if server status check fails transiently
    }
  }

  async loginWithPassword(email: string, password: string): Promise<boolean> {
    this.clearMessages();
    this._busy.set(true);
    try {
      const session = await firstValueFrom(
        this.http.post<AuthSessionResponse>('/api/auth/login', {
          email: email.trim(),
          password,
        }),
      );
      this.applySession(session);
      await this.router.navigateByUrl('/');
      return true;
    } catch (err) {
      this._error.set(
        this.extractErrorMessage(err, 'No se pudo iniciar sesión.'),
      );
      return false;
    } finally {
      this._busy.set(false);
    }
  }

  async registerWithPassword(
    email: string,
    password: string,
    name?: string,
  ): Promise<boolean> {
    this.clearMessages();
    this._busy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<RegisterResponse>('/api/auth/register', {
          email: email.trim(),
          password,
          name: name?.trim() || undefined,
        }),
      );

      if (res.needsEmailConfirmation) {
        this._infoMessage.set(
          res.message ||
            'Cuenta creada. Revisa tu correo electrónico para confirmar tu cuenta.',
        );
        return true;
      }

      if (res.accessToken && res.user) {
        this.applySession({
          accessToken: res.accessToken,
          refreshToken: res.refreshToken ?? '',
          expiresIn: res.expiresIn ?? 3600,
          user: res.user,
        });
        await this.router.navigateByUrl('/');
        return true;
      }

      this._infoMessage.set(
        'Cuenta creada correctamente. Ya puedes iniciar sesión.',
      );
      return true;
    } catch (err) {
      this._error.set(
        this.extractErrorMessage(err, 'No se pudo crear la cuenta.'),
      );
      return false;
    } finally {
      this._busy.set(false);
    }
  }

  async loginWithGoogle(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.clearMessages();
    this._busy.set(true);

    try {
      const origin = encodeURIComponent(window.location.origin);
      const res = await firstValueFrom(
        this.http.get<{
          url: string;
          codeVerifier: string;
          callbackUrl: string;
        }>(`/api/auth/google/url?origin=${origin}`),
      );

      this.pendingCodeVerifier = res.codeVerifier;
      const popup = window.open(
        res.url,
        'mimo_google_oauth',
        'width=540,height=680',
      );

      if (!popup) {
        this.pendingCodeVerifier = null;
        this._busy.set(false);
        this._error.set(
          'Tu navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes e inténtalo de nuevo.',
        );
        return;
      }

      const checkClosed = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(checkClosed);
          if (this.pendingCodeVerifier) {
            this._busy.set(false);
          }
        }
      }, 450);
    } catch (err) {
      this.pendingCodeVerifier = null;
      this._busy.set(false);
      this._error.set(
        this.extractErrorMessage(
          err,
          'No se pudo iniciar el acceso con Google.',
        ),
      );
    }
  }

  private async handleOAuthCallbackMessage(data: {
    code?: string | null;
    hash?: string | null;
    error?: string | null;
  }): Promise<void> {
    if (data.error) {
      this.pendingCodeVerifier = null;
      this._busy.set(false);
      this._error.set('Acceso con Google cancelado o no autorizado.');
      return;
    }

    this._busy.set(true);
    try {
      if (data.code && this.pendingCodeVerifier) {
        const codeVerifier = this.pendingCodeVerifier;
        this.pendingCodeVerifier = null;
        const session = await firstValueFrom(
          this.http.post<AuthSessionResponse>('/api/auth/google/exchange', {
            code: data.code,
            codeVerifier,
          }),
        );
        this.applySession(session);
        await this.router.navigateByUrl('/');
        return;
      }

      if (data.hash) {
        const hashParams = new URLSearchParams(data.hash.replace(/^#/, ''));
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token') ?? '';
        const expiresIn = Number(hashParams.get('expires_in') ?? 3600);
        if (accessToken) {
          const session = await firstValueFrom(
            this.http.post<AuthSessionResponse>('/api/auth/session', {
              accessToken,
              refreshToken,
              expiresIn,
            }),
          );
          this.pendingCodeVerifier = null;
          this.applySession(session);
          await this.router.navigateByUrl('/');
          return;
        }
      }

      this._error.set('No se recibieron credenciales válidas desde Google.');
    } catch (err) {
      this._error.set(
        this.extractErrorMessage(
          err,
          'No se pudo validar la sesión con Google.',
        ),
      );
    } finally {
      this.pendingCodeVerifier = null;
      this._busy.set(false);
    }
  }

  async tryRefreshToken(): Promise<string | null> {
    const refreshToken = this._refreshToken();
    if (!refreshToken) return null;
    if (this.refreshInFlight) return this.refreshInFlight;

    this.refreshInFlight = (async () => {
      try {
        const session = await firstValueFrom(
          this.http.post<AuthSessionResponse>('/api/auth/refresh', {
            refreshToken,
          }),
        );
        this.applySession(session);
        return session.accessToken;
      } catch {
        this.clearSession();
        return null;
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  async logout(): Promise<void> {
    const token = this._accessToken();
    this.clearSession();
    if (token && isPlatformBrowser(this.platformId)) {
      try {
        await firstValueFrom(
          this.http.post<void>(
            '/api/auth/logout',
            {},
            {headers: {Authorization: `Bearer ${token}`}},
          ),
        );
      } catch {
        // Ignore upstream logout failure
      }
    }
    await this.router.navigateByUrl('/login');
  }

  handleUnauthorized(): void {
    this.clearSession();
    if (isPlatformBrowser(this.platformId)) {
      void this.router.navigateByUrl('/login');
    }
  }

  private applySession(session: AuthSessionResponse): void {
    this._accessToken.set(session.accessToken);
    this._refreshToken.set(session.refreshToken || null);
    this._user.set(session.user);
    this._error.set(null);
    this.scheduleRefresh(session.expiresIn);
  }

  private clearSession(): void {
    this.clearRefreshTimer();
    this.pendingCodeVerifier = null;
    this._accessToken.set(null);
    this._refreshToken.set(null);
    this._user.set(null);
  }

  private scheduleRefresh(expiresInSeconds: number): void {
    this.clearRefreshTimer();
    if (!isPlatformBrowser(this.platformId) || !this._refreshToken()) return;
    const delayMs = Math.max(30_000, (expiresInSeconds - 60) * 1000);
    this.refreshTimerId = window.setTimeout(() => {
      void this.tryRefreshToken();
    }, delayMs);
  }

  private clearRefreshTimer(): void {
    if (this.refreshTimerId !== null && isPlatformBrowser(this.platformId)) {
      window.clearTimeout(this.refreshTimerId);
      this.refreshTimerId = null;
    }
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const apiError = (err.error as {error?: string} | null)?.error;
      if (typeof apiError === 'string' && apiError.trim()) {
        return apiError;
      }
    }
    return fallback;
  }
}
