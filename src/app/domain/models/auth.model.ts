export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
  provider?: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUser;
}

export interface AuthStatusResponse {
  configured: boolean;
  callbackUrl: string;
  supabaseCallbackUrl?: string;
}
