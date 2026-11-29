import {createHash, randomBytes} from 'node:crypto';
import {AuthSessionResponse, AuthUser} from '../app/domain/models/auth.model';

export interface SupabaseAuthConfig {
  url: string;
  anonKey: string;
}

export function getSupabaseAuthConfig(): SupabaseAuthConfig | null {
  const url = process.env['SUPABASE_URL']?.trim();
  const anonKey = process.env['SUPABASE_ANON_KEY']?.trim();

  if (url && anonKey && url.startsWith('https://')) {
    return {
      url: url.replace(/\/$/, ''),
      anonKey,
    };
  }
  return null;
}

function base64UrlEncode(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function mapSupabaseUser(raw: Record<string, unknown>): AuthUser {
  const metadata =
    raw['user_metadata'] && typeof raw['user_metadata'] === 'object'
      ? (raw['user_metadata'] as Record<string, unknown>)
      : {};
  const appMeta =
    raw['app_metadata'] && typeof raw['app_metadata'] === 'object'
      ? (raw['app_metadata'] as Record<string, unknown>)
      : {};

  const fullName =
    typeof metadata['full_name'] === 'string'
      ? metadata['full_name']
      : typeof metadata['name'] === 'string'
        ? metadata['name']
        : undefined;

  const avatarUrl =
    typeof metadata['avatar_url'] === 'string'
      ? metadata['avatar_url']
      : typeof metadata['picture'] === 'string'
        ? metadata['picture']
        : undefined;

  const provider =
    typeof appMeta['provider'] === 'string' ? appMeta['provider'] : undefined;

  return {
    id: String(raw['id'] ?? ''),
    email: String(raw['email'] ?? ''),
    name: fullName?.trim() || undefined,
    avatarUrl,
    provider,
  };
}

function mapSupabaseSession(data: Record<string, unknown>): AuthSessionResponse {
  const rawUser =
    data['user'] && typeof data['user'] === 'object'
      ? (data['user'] as Record<string, unknown>)
      : {};

  return {
    accessToken: String(data['access_token'] ?? ''),
    refreshToken: String(data['refresh_token'] ?? ''),
    expiresIn: Number(data['expires_in'] ?? 3600),
    user: mapSupabaseUser(rawUser),
  };
}

function translateSupabaseAuthError(rawMsg: string, fallback: string): string {
  const lower = rawMsg.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Correo electrónico o contraseña incorrectos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Tu cuenta aún no está confirmada. Revisa tu correo (incluido Spam) o pulsa «Reenviar correo de confirmación».';
  }
  if (lower.includes('user already registered')) {
    return 'Ya existe una cuenta registrada con ese correo electrónico.';
  }
  if (lower.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (
    lower.includes('email rate limit') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    return 'Límite de envío de correos de Supabase alcanzado (en el plan gratuito son ~2 correos/hora). Revisa Spam o desactiva «Confirm email» en Supabase → Authentication → Providers → Email.';
  }
  if (lower.includes('provider is not enabled')) {
    return 'El acceso con Google no está habilitado todavía en tu proyecto Supabase.';
  }
  return fallback;
}

async function parseSupabaseError(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await res.json()) as Record<string, unknown>;
    const rawMsg =
      (typeof body['error_description'] === 'string' && body['error_description']) ||
      (typeof body['msg'] === 'string' && body['msg']) ||
      (typeof body['message'] === 'string' && body['message']) ||
      (typeof body['error'] === 'string' && body['error']) ||
      '';
    return translateSupabaseAuthError(rawMsg, fallback);
  } catch {
    return fallback;
  }
}

export class SupabaseAuthClient {
  constructor(private readonly cfg: SupabaseAuthConfig) {}

  private baseHeaders(bearerToken?: string): Record<string, string> {
    const headers: Record<string, string> = {
      apikey: this.cfg.anonKey,
      'Content-Type': 'application/json',
    };
    if (bearerToken) {
      headers['Authorization'] = `Bearer ${bearerToken}`;
    }
    return headers;
  }

  async verifyAccessToken(accessToken: string): Promise<AuthUser | null> {
    if (!accessToken.trim()) return null;
    try {
      const res = await fetch(`${this.cfg.url}/auth/v1/user`, {
        method: 'GET',
        headers: this.baseHeaders(accessToken),
      });
      if (!res.ok) return null;
      const raw = (await res.json()) as Record<string, unknown>;
      const user = mapSupabaseUser(raw);
      return user.id ? user : null;
    } catch {
      return null;
    }
  }

  async signInWithPassword(
    email: string,
    password: string,
  ): Promise<{
    session?: AuthSessionResponse;
    needsEmailConfirmation?: boolean;
    error?: string;
    status: number;
  }> {
    const res = await fetch(
      `${this.cfg.url}/auth/v1/token?grant_type=password`,
      {
        method: 'POST',
        headers: this.baseHeaders(),
        body: JSON.stringify({email, password}),
      },
    );

    if (!res.ok) {
      const parsedError = await parseSupabaseError(
        res,
        'No se pudo iniciar sesión. Revisa tus credenciales.',
      );
      return {
        status: res.status === 400 ? 401 : res.status,
        needsEmailConfirmation: parsedError.includes('no está confirmada'),
        error: parsedError,
      };
    }

    const data = (await res.json()) as Record<string, unknown>;
    const session = mapSupabaseSession(data);
    if (!session.accessToken || !session.user.id) {
      return {status: 401, error: 'Sesión no válida recibida de Supabase.'};
    }
    return {status: 200, session};
  }

  async signUpWithPassword(
    email: string,
    password: string,
    name?: string,
    emailRedirectTo?: string,
  ): Promise<{
    session?: AuthSessionResponse;
    needsEmailConfirmation?: boolean;
    message?: string;
    error?: string;
    status: number;
  }> {
    const body: Record<string, unknown> = {email, password};
    if (name?.trim()) {
      body['data'] = {full_name: name.trim()};
    }

    const signupUrl = new URL(`${this.cfg.url}/auth/v1/signup`);
    if (emailRedirectTo?.trim()) {
      signupUrl.searchParams.set('redirect_to', emailRedirectTo.trim());
    }

    const res = await fetch(signupUrl.toString(), {
      method: 'POST',
      headers: this.baseHeaders(),
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      return {
        status: res.status,
        error: await parseSupabaseError(
          res,
          'No se pudo crear la cuenta. Inténtalo de nuevo.',
        ),
      };
    }

    const data = (await res.json()) as Record<string, unknown>;
    if (typeof data['access_token'] === 'string' && data['access_token']) {
      return {
        status: 201,
        session: mapSupabaseSession(data),
      };
    }

    // Supabase devuelve identities: [] (sin enviar correo) si el email ya existe en la base de datos
    const identities = data['identities'];
    if (Array.isArray(identities) && identities.length === 0) {
      return {
        status: 409,
        needsEmailConfirmation: true,
        error:
          'Ese correo ya está registrado (o pendiente de confirmar), por eso Supabase no ha enviado un nuevo correo. Prueba a iniciar sesión, usar «Continuar con Google» o reenviar el correo de confirmación.',
      };
    }

    return {
      status: 201,
      needsEmailConfirmation: true,
      message:
        'Cuenta creada. Revisa tu bandeja de entrada y la carpeta de Spam. Si usas el SMTP gratuito de Supabase (límite de ~2 correos/hora) y no te llega, puedes reenviarlo o desactivar «Confirm email» en Supabase.',
    };
  }

  async resendSignupConfirmation(
    email: string,
    emailRedirectTo?: string,
  ): Promise<{message?: string; error?: string; status: number}> {
    const resendUrl = new URL(`${this.cfg.url}/auth/v1/resend`);
    if (emailRedirectTo?.trim()) {
      resendUrl.searchParams.set('redirect_to', emailRedirectTo.trim());
    }

    const res = await fetch(resendUrl.toString(), {
      method: 'POST',
      headers: this.baseHeaders(),
      body: JSON.stringify({type: 'signup', email}),
    });

    if (!res.ok) {
      return {
        status: res.status,
        error: await parseSupabaseError(
          res,
          'No se pudo reenviar el correo de confirmación.',
        ),
      };
    }

    return {
      status: 200,
      message:
        'Correo de confirmación reenviado. Revisa tu bandeja de entrada y Spam en los próximos minutos.',
    };
  }

  async refreshSession(
    refreshToken: string,
  ): Promise<{session?: AuthSessionResponse; error?: string; status: number}> {
    const res = await fetch(
      `${this.cfg.url}/auth/v1/token?grant_type=refresh_token`,
      {
        method: 'POST',
        headers: this.baseHeaders(),
        body: JSON.stringify({refresh_token: refreshToken}),
      },
    );

    if (!res.ok) {
      return {
        status: 401,
        error: 'Tu sesión ha expirado. Inicia sesión de nuevo.',
      };
    }

    const data = (await res.json()) as Record<string, unknown>;
    const session = mapSupabaseSession(data);
    if (!session.accessToken || !session.user.id) {
      return {status: 401, error: 'No se pudo renovar la sesión.'};
    }
    return {status: 200, session};
  }

  async signOut(accessToken: string): Promise<void> {
    if (!accessToken.trim()) return;
    try {
      await fetch(`${this.cfg.url}/auth/v1/logout`, {
        method: 'POST',
        headers: this.baseHeaders(accessToken),
      });
    } catch {
      // Ignore logout upstream errors
    }
  }

  buildGoogleOAuthUrl(callbackUrl: string): {
    url: string;
    codeVerifier: string;
    callbackUrl: string;
  } {
    const codeVerifier = base64UrlEncode(randomBytes(32));
    const codeChallenge = base64UrlEncode(
      createHash('sha256').update(codeVerifier).digest(),
    );

    const params = new URLSearchParams({
      provider: 'google',
      redirect_to: callbackUrl,
      code_challenge: codeChallenge,
      code_challenge_method: 's256',
    });

    return {
      url: `${this.cfg.url}/auth/v1/authorize?${params.toString()}`,
      codeVerifier,
      callbackUrl,
    };
  }

  async exchangeGoogleCode(
    authCode: string,
    codeVerifier: string,
  ): Promise<{session?: AuthSessionResponse; error?: string; status: number}> {
    const res = await fetch(`${this.cfg.url}/auth/v1/token?grant_type=pkce`, {
      method: 'POST',
      headers: this.baseHeaders(),
      body: JSON.stringify({
        auth_code: authCode,
        code_verifier: codeVerifier,
      }),
    });

    if (!res.ok) {
      return {
        status: 401,
        error: await parseSupabaseError(
          res,
          'No se pudo completar el acceso con Google.',
        ),
      };
    }

    const data = (await res.json()) as Record<string, unknown>;
    const session = mapSupabaseSession(data);
    if (!session.accessToken || !session.user.id) {
      return {status: 401, error: 'No se recibió una sesión válida de Google.'};
    }
    return {status: 200, session};
  }
}
