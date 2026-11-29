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

interface PreparedGoogleOAuth {
  url: string;
  codeVerifier: string;
  callbackUrl: string;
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
  private readonly _supabaseCallbackUrl = signal<string>('');
  private readonly _busy = signal<boolean>(false);
  private readonly _error = signal<string | null>(null);
  private readonly _infoMessage = signal<string | null>(null);
  private readonly _pendingConfirmationEmail = signal<string | null>(null);

  private pendingCodeVerifier: string | null = null;
  private oauthExchangeInFlight = false;
  private preparedGoogleOAuth: PreparedGoogleOAuth | null = null;
  private refreshTimerId: number | null = null;
  private refreshInFlight: Promise<string | null> | null = null;

  readonly user = this._user.asReadonly();
  readonly accessToken = this._accessToken.asReadonly();
  readonly supabaseConfigured = this._supabaseConfigured.asReadonly();
  readonly callbackUrl = this._callbackUrl.asReadonly();
  readonly supabaseCallbackUrl = this._supabaseCallbackUrl.asReadonly();
  readonly busy = this._busy.asReadonly();
  readonly error = this._error.asReadonly();
  readonly infoMessage = this._infoMessage.asReadonly();
  readonly pendingConfirmationEmail =
    this._pendingConfirmationEmail.asReadonly();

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
      void this.checkWindowHashForSession();

      const onMessage = (event: MessageEvent): void => {
        if (!this.isTrustedMessageOrigin(event.origin)) return;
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

      let oauthChannel: BroadcastChannel | null = null;
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          oauthChannel = new BroadcastChannel('mimo_oauth_channel');
          oauthChannel.onmessage = (event: MessageEvent) => {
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
        } catch {
          oauthChannel = null;
        }
      }

      this.destroyRef.onDestroy(() => {
        window.removeEventListener('message', onMessage);
        oauthChannel?.close();
        this.clearRefreshTimer();
      });
    }
  }

  private isTrustedMessageOrigin(origin: string): boolean {
    if (!origin) return false;
    if (origin === window.location.origin) return true;
    try {
      const host = new URL(origin).hostname.toLowerCase();
      return (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.endsWith('.run.app') ||
        host.endsWith('.vercel.app')
      );
    } catch {
      return false;
    }
  }

  clearMessages(): void {
    this._error.set(null);
    this._infoMessage.set(null);
    this._pendingConfirmationEmail.set(null);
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
      this._supabaseCallbackUrl.set(status.supabaseCallbackUrl ?? '');

      if (status.configured) {
        void this.prefetchGoogleOAuthUrl();
      }
    } catch {
      // Keep default status if server status check fails transiently
    }
  }

  private async prefetchGoogleOAuthUrl(): Promise<PreparedGoogleOAuth | null> {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const origin = encodeURIComponent(window.location.origin);
      const res = await firstValueFrom(
        this.http.get<PreparedGoogleOAuth>(
          `/api/auth/google/url?origin=${origin}`,
        ),
      );
      this.preparedGoogleOAuth = res;
      return res;
    } catch {
      this.preparedGoogleOAuth = null;
      return null;
    }
  }

  private async checkWindowHashForSession(): Promise<void> {
    const hash = window.location.hash || '';
    if (!hash.includes('access_token=')) return;

    const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
    const accessToken = hashParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token') ?? '';
    const expiresIn = Number(hashParams.get('expires_in') ?? 3600);
    if (!accessToken) return;

    window.history.replaceState(null, '', window.location.pathname);
    this._busy.set(true);
    try {
      const session = await firstValueFrom(
        this.http.post<AuthSessionResponse>('/api/auth/session', {
          accessToken,
          refreshToken,
          expiresIn,
        }),
      );
      this.applySession(session);
      await this.router.navigateByUrl('/');
    } catch (err) {
      this._error.set(
        this.extractErrorMessage(
          err,
          'No se pudo validar la sesión de Google.',
        ),
      );
    } finally {
      this._busy.set(false);
    }
  }

  async loginWithPassword(email: string, password: string): Promise<boolean> {
    this.clearMessages();
    this._busy.set(true);
    const cleanEmail = email.trim();
    try {
      const session = await firstValueFrom(
        this.http.post<AuthSessionResponse>('/api/auth/login', {
          email: cleanEmail,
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
      if (this.hasNeedsEmailConfirmationFlag(err)) {
        this._pendingConfirmationEmail.set(cleanEmail);
      }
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
    const cleanEmail = email.trim();
    try {
      const origin = isPlatformBrowser(this.platformId)
        ? window.location.origin
        : undefined;
      const res = await firstValueFrom(
        this.http.post<RegisterResponse>('/api/auth/register', {
          email: cleanEmail,
          password,
          name: name?.trim() || undefined,
          origin,
        }),
      );

      if (res.needsEmailConfirmation) {
        this._pendingConfirmationEmail.set(cleanEmail);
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
      if (this.hasNeedsEmailConfirmationFlag(err)) {
        this._pendingConfirmationEmail.set(cleanEmail);
      }
      return false;
    } finally {
      this._busy.set(false);
    }
  }

  async resendConfirmationEmail(): Promise<void> {
    const email = this._pendingConfirmationEmail();
    if (!email || this._busy()) return;
    this._error.set(null);
    this._infoMessage.set(null);
    this._busy.set(true);
    try {
      const origin = isPlatformBrowser(this.platformId)
        ? window.location.origin
        : undefined;
      const res = await firstValueFrom(
        this.http.post<{message?: string}>('/api/auth/resend', {
          email,
          origin,
        }),
      );
      this._infoMessage.set(
        res.message ||
          'Correo de confirmación reenviado. Revisa tu bandeja de entrada y Spam.',
      );
    } catch (err) {
      this._error.set(
        this.extractErrorMessage(
          err,
          'No se pudo reenviar el correo de confirmación.',
        ),
      );
    } finally {
      this._busy.set(false);
    }
  }

  async loginWithGoogle(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.clearMessages();
    this._busy.set(true);

    // Usar URL pre-cargada para abrir el popup de forma síncrona dentro del clic
    // y evitar bloqueos de navegador; si aún no estaba lista, abrir about:blank primero.
    const prepared = this.preparedGoogleOAuth;
    this.preparedGoogleOAuth = null;

    if (prepared) {
      this.pendingCodeVerifier = prepared.codeVerifier;
      const popup = window.open(
        prepared.url,
        'mimo_google_oauth',
        'width=540,height=680',
      );
      void this.prefetchGoogleOAuthUrl();

      if (!popup) {
        this.pendingCodeVerifier = null;
        this._busy.set(false);
        this._error.set(
          'Tu navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes e inténtalo de nuevo.',
        );
        return;
      }
      this.watchPopupClose(popup);
      return;
    }

    const popup = window.open(
      'about:blank',
      'mimo_google_oauth',
      'width=540,height=680',
    );
    if (!popup) {
      this._busy.set(false);
      this._error.set(
        'Tu navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes e inténtalo de nuevo.',
      );
      return;
    }

    try {
      const origin = encodeURIComponent(window.location.origin);
      const res = await firstValueFrom(
        this.http.get<PreparedGoogleOAuth>(
          `/api/auth/google/url?origin=${origin}`,
        ),
      );
      this.pendingCodeVerifier = res.codeVerifier;
      popup.location.href = res.url;
      this.watchPopupClose(popup);
      void this.prefetchGoogleOAuthUrl();
    } catch (err) {
      popup.close();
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

  private watchPopupClose(popup: Window): void {
    const checkClosed = window.setInterval(() => {
      if (popup.closed) {
        window.clearInterval(checkClosed);
        window.setTimeout(() => {
          if (this.pendingCodeVerifier && !this.isAuthenticated()) {
            this._busy.set(false);
          }
        }, 350);
      }
    }, 450);
  }

  private async handleOAuthCallbackMessage(data: {
    code?: string | null;
    hash?: string | null;
    error?: string | null;
  }): Promise<void> {
    if (this.oauthExchangeInFlight || this.isAuthenticated()) {
      return;
    }

    if (data.error) {
      this.pendingCodeVerifier = null;
      this._busy.set(false);
      this._error.set(`Error de Google / Supabase: ${data.error}`);
      return;
    }

    this.oauthExchangeInFlight = true;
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
      this.oauthExchangeInFlight = false;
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
    void this.prefetchGoogleOAuthUrl();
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

  private hasNeedsEmailConfirmationFlag(err: unknown): boolean {
    if (err instanceof HttpErrorResponse) {
      return Boolean(
        (err.error as {needsEmailConfirmation?: boolean} | null)
          ?.needsEmailConfirmation,
      );
    }
    return false;
  }
}
