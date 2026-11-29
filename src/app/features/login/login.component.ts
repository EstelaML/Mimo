import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {AuthService} from '../../core/services/auth.service';

type AuthMode = 'login' | 'register';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto flex min-h-[calc(100vh-140px)] max-w-md flex-col justify-center py-6">
      <div
        class="rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-6 shadow-sm dark:border-[#1D2522] dark:bg-[#0E1211] sm:p-8"
      >
        <!-- Identidad de la app -->
        <div class="text-center">
          <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E2DDD2] bg-[#F6F3EC] dark:border-[#1D2522] dark:bg-[#0A0D0C]">
            <img
              src="mimo-256.ico"
              alt=""
              aria-hidden="true"
              width="32"
              height="32"
              class="h-8 w-8 rounded-lg object-contain"
            />
          </div>
          <h1 class="text-2xl font-semibold tracking-tight text-[#19221F] dark:text-[#F1EFEA] sm:text-3xl">
            Bienvenido a Mimo
          </h1>
          <p class="mt-1.5 text-sm text-[#5A635D] dark:text-[#9EA8A3]">
            Accede a tu espacio privado para gestionar tus plantas, sustratos y riegos.
          </p>
        </div>

        <!-- Aviso si faltan variables de Supabase -->
        @if (!auth.supabaseConfigured()) {
          <div
            class="mt-5 rounded-xl border border-[#C67D2E]/40 bg-[#FDF7ED] p-3.5 text-xs text-[#7D4B15] dark:border-[#E5A44D]/35 dark:bg-[#19140D] dark:text-[#F0C27B]"
            role="status"
          >
            <p class="font-semibold">Configuración de Supabase pendiente</p>
            <p class="mt-1 leading-relaxed">
              Define <code class="font-mono">SUPABASE_URL</code> y
              <code class="font-mono">SUPABASE_ANON_KEY</code> en el entorno del servidor, ejecuta los scripts SQL de
              <code class="font-mono">supabase/</code> y añade esta URL de callback en Google/Supabase Auth:
            </p>
            @if (auth.callbackUrl()) {
              <p class="mt-1.5 break-all rounded bg-black/5 px-2 py-1 font-mono text-[11px] dark:bg-white/5">
                {{ auth.callbackUrl() }}
              </p>
            }
          </div>
        }

        <!-- Pestañas Login / Registro -->
        <div
          class="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-[#EDE8DC] p-1 dark:bg-[#0A0D0C]"
          role="tablist"
          aria-label="Modo de acceso"
        >
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="mode() === 'login'"
            (click)="switchMode('login')"
            class="min-h-[40px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
            [class.bg-[#FCFBF7]]="mode() === 'login'"
            [class.dark:bg-[#141A18]]="mode() === 'login'"
            [class.text-[#19221F]]="mode() === 'login'"
            [class.dark:text-[#F1EFEA]]="mode() === 'login'"
            [class.shadow-xs]="mode() === 'login'"
            [class.text-[#5A635D]]="mode() !== 'login'"
            [class.dark:text-[#9EA8A3]]="mode() !== 'login'"
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="mode() === 'register'"
            (click)="switchMode('register')"
            class="min-h-[40px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
            [class.bg-[#FCFBF7]]="mode() === 'register'"
            [class.dark:bg-[#141A18]]="mode() === 'register'"
            [class.text-[#19221F]]="mode() === 'register'"
            [class.dark:text-[#F1EFEA]]="mode() === 'register'"
            [class.shadow-xs]="mode() === 'register'"
            [class.text-[#5A635D]]="mode() !== 'register'"
            [class.dark:text-[#9EA8A3]]="mode() !== 'register'"
          >
            Crear cuenta
          </button>
        </div>

        <!-- Botón de Google OAuth -->
        <div class="mt-5">
          <button
            type="button"
            [disabled]="auth.busy()"
            (click)="auth.loginWithGoogle()"
            class="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#DDD7C9] bg-white px-4 py-2.5 text-sm font-semibold text-[#19221F] transition-colors hover:bg-[#F6F3EC] disabled:opacity-55 dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:hover:bg-[#1D2522]"
          >
            <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
              />
              <path
                fill="#34A853"
                d="M3.6 7.5l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 8.3 2.5 5.1 4.6 3.6 7.5z"
              />
              <path
                fill="#FBBC05"
                d="M12 21.5c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.5 3.1 4.7 5.3 8.8 5.3z"
              />
              <path
                fill="#4285F4"
                d="M21.1 12.3c0-.6-.1-1.2-.2-1.7H12v3.9h5.5c-.3 1.4-1.1 2.5-2.1 3.3l2.9 2.4c1.7-1.6 2.8-3.9 2.8-7.9z"
              />
            </svg>
            <span>Continuar con Google</span>
          </button>

          @if (auth.supabaseConfigured()) {
            <button
              type="button"
              (click)="showOAuthHelp.set(!showOAuthHelp())"
              class="mt-2 w-full text-center text-[11px] text-[#7F8782] underline-offset-4 hover:text-[#1F5C4D] hover:underline dark:text-[#8E9994] dark:hover:text-[#6CD4B2]"
            >
              {{ showOAuthHelp() ? 'Ocultar ayuda de URLs OAuth' : '¿Error al conectar con Google? Ver URLs requeridas' }}
            </button>

            @if (showOAuthHelp()) {
              <div
                class="mt-2.5 space-y-2 rounded-xl border border-[#E2DDD2] bg-[#F6F3EC] p-3 text-[11px] text-[#5A635D] dark:border-[#1D2522] dark:bg-[#0A0D0C] dark:text-[#9EA8A3]"
              >
                <div>
                  <span class="font-semibold text-[#19221F] dark:text-[#F1EFEA]">1. En Google Cloud Console (URI autorizada):</span>
                  <p class="mt-0.5 break-all rounded bg-black/5 px-2 py-1 font-mono dark:bg-white/5">
                    {{ auth.supabaseCallbackUrl() || 'https://TU-ID-PROYECTO.supabase.co/auth/v1/callback' }}
                  </p>
                </div>
                <div>
                  <span class="font-semibold text-[#19221F] dark:text-[#F1EFEA]">2. En Supabase (Authentication → Redirect URLs):</span>
                  <p class="mt-0.5 break-all rounded bg-black/5 px-2 py-1 font-mono dark:bg-white/5">
                    {{ auth.callbackUrl() }}
                  </p>
                </div>
              </div>
            }
          }
        </div>

        <!-- Separador -->
        <div class="my-5 flex items-center gap-3">
          <div class="h-px flex-1 bg-[#E2DDD2] dark:bg-[#1D2522]"></div>
          <span class="text-xs text-[#7F8782] dark:text-[#8E9994]">
            o con correo y contraseña
          </span>
          <div class="h-px flex-1 bg-[#E2DDD2] dark:bg-[#1D2522]"></div>
        </div>

        <!-- Alertas de error o confirmación -->
        @if (auth.error(); as errorMsg) {
          <div
            class="mb-4 flex items-start gap-2 rounded-xl border border-[#C85A3B]/45 bg-[#FFF5F2] p-3 text-xs text-[#A64227] dark:border-[#E88367]/40 dark:bg-[#1E100D] dark:text-[#F5B09E]"
            role="alert"
          >
            <mat-icon class="mt-0.5 shrink-0 !text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">error_outline</mat-icon>
            <span>{{ errorMsg }}</span>
          </div>
        }

        @if (auth.infoMessage(); as infoMsg) {
          <div
            class="mb-4 flex items-start gap-2 rounded-xl border border-[#1F5C4D]/35 bg-[#EEF5F2] p-3 text-xs text-[#1F5C4D] dark:border-[#6CD4B2]/35 dark:bg-[#12201C] dark:text-[#6CD4B2]"
            role="status"
          >
            <mat-icon class="mt-0.5 shrink-0 !text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">mark_email_read</mat-icon>
            <span>{{ infoMsg }}</span>
          </div>
        }

        @if (auth.pendingConfirmationEmail(); as pendingEmail) {
          <div class="mb-4">
            <button
              type="button"
              [disabled]="auth.busy()"
              (click)="auth.resendConfirmationEmail()"
              class="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#DDD7C9] bg-[#F6F3EC] px-3 py-2 text-xs font-semibold text-[#19221F] transition-colors hover:bg-[#EDE8DC] disabled:opacity-50 dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:hover:bg-[#1D2522]"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">forward_to_inbox</mat-icon>
              <span>Reenviar correo a {{ pendingEmail }}</span>
            </button>
          </div>
        }

        <!-- Formulario reactivo de correo y contraseña -->
        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
          @if (mode() === 'register') {
            <div>
              <label
                for="auth-name"
                class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
              >
                Nombre o apodo (opcional)
              </label>
              <input
                id="auth-name"
                type="text"
                formControlName="name"
                autocomplete="name"
                placeholder="Ej. Estela"
                class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
              />
            </div>
          }

          <div>
            <label
              for="auth-email"
              class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
            >
              Correo electrónico
            </label>
            <input
              id="auth-email"
              type="email"
              formControlName="email"
              autocomplete="email"
              placeholder="tu@correo.com"
              class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
            />
          </div>

          <div>
            <label
              for="auth-password"
              class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
            >
              Contraseña
            </label>
            <div class="relative">
              <input
                id="auth-password"
                [type]="showPassword() ? 'text' : 'password'"
                formControlName="password"
                [autocomplete]="
                  mode() === 'login' ? 'current-password' : 'new-password'
                "
                placeholder="Mínimo 6 caracteres"
                class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white py-2 pl-3.5 pr-11 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
              />
              <button
                type="button"
                (click)="showPassword.set(!showPassword())"
                class="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#5A635D] hover:text-[#19221F] dark:text-[#9EA8A3] dark:hover:text-[#F1EFEA]"
                [attr.aria-label]="
                  showPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'
                "
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">
                  {{ showPassword() ? 'visibility_off' : 'visibility' }}
                </mat-icon>
              </button>
            </div>
          </div>

          <button
            type="submit"
            [disabled]="form.invalid || auth.busy()"
            class="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1F5C4D] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#18483C] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#2C7A63] dark:hover:bg-[#348F74]"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">
              {{ mode() === 'login' ? 'login' : 'person_add' }}
            </mat-icon>
            <span>
              {{
                auth.busy()
                  ? 'Procesando...'
                  : mode() === 'login'
                    ? 'Entrar a mis plantas'
                    : 'Crear mi cuenta'
              }}
            </span>
          </button>
        </form>
      </div>
    </section>
  `,
})
export class LoginComponent {
  readonly auth = inject(AuthService);

  readonly mode = signal<AuthMode>('login');
  readonly showPassword = signal<boolean>(false);
  readonly showOAuthHelp = signal<boolean>(false);

  readonly form = new FormGroup({
    name: new FormControl<string>('', {nonNullable: true}),
    email: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(6)],
    }),
  });

  switchMode(next: AuthMode): void {
    this.mode.set(next);
    this.auth.clearMessages();
  }

  async submit(): Promise<void> {
    if (this.form.invalid || this.auth.busy()) return;
    const {email, password, name} = this.form.getRawValue();
    if (this.mode() === 'login') {
      await this.auth.loginWithPassword(email, password);
    } else {
      await this.auth.registerWithPassword(email, password, name);
    }
  }
}
