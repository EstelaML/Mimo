import {DOCUMENT, isPlatformBrowser} from '@angular/common';
import {
  effect,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';

const THEME_STORAGE_KEY = 'botanica-hogar-theme';

@Injectable({providedIn: 'root'})
export class ThemeService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);

  private readonly _isDark = signal<boolean>(false);
  readonly isDark = this._isDark.asReadonly();

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') {
        this._isDark.set(true);
      } else if (saved === 'light') {
        this._isDark.set(false);
      } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
        this._isDark.set(true);
      }

      effect(() => {
        const dark = this._isDark();
        const root = this.document.documentElement;
        if (dark) {
          root.classList.add('dark');
        } else {
          root.classList.remove('dark');
        }
        window.localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
      });
    }
  }

  toggle(): void {
    this._isDark.update((prev) => !prev);
  }
}
