import {ChangeDetectionStrategy, Component, input} from '@angular/core';
import {AvatarKey} from '../../../domain/models/plant.model';

@Component({
  selector: 'app-botanical-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#EFEAE0] via-[#E8E2D5] to-[#DFD9CC] text-[#1F5C4D] dark:from-[#1B2421] dark:via-[#212B27] dark:to-[#17201D] dark:text-[#6CD4B2]"
      [attr.aria-label]="alt()"
      role="img"
    >
      @switch (avatarKey()) {
        @case ('ficus') {
          <svg
            class="h-20 w-20 opacity-90"
            viewBox="0 0 96 96"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M34 62H62L58 82H38L34 62Z"
              fill="#C85A3B"
              fill-opacity="0.28"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path d="M48 62V26" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
            <path
              d="M48 44C36 42 30 33 34 23C42 24 47 33 48 44Z"
              fill="currentColor"
              fill-opacity="0.22"
              stroke="currentColor"
              stroke-width="2"
            />
            <path
              d="M48 38C59 35 65 25 60 16C52 18 48 27 48 38Z"
              fill="#D49B42"
              fill-opacity="0.24"
              stroke="currentColor"
              stroke-width="2"
            />
            <path
              d="M48 53C57 52 64 46 62 39C55 40 50 45 48 53Z"
              fill="currentColor"
              fill-opacity="0.22"
              stroke="currentColor"
              stroke-width="2"
            />
          </svg>
        }
        @case ('calathea') {
          <svg
            class="h-20 w-20 opacity-90"
            viewBox="0 0 96 96"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M33 63H63L59 82H37L33 63Z"
              fill="#8D5B6E"
              fill-opacity="0.28"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              d="M48 63C40 46 28 41 26 28C36 25 47 37 48 63Z"
              fill="currentColor"
              fill-opacity="0.22"
              stroke="currentColor"
              stroke-width="2"
            />
            <path
              d="M48 63C56 46 68 41 70 28C60 25 49 37 48 63Z"
              fill="currentColor"
              fill-opacity="0.22"
              stroke="currentColor"
              stroke-width="2"
            />
            <path
              d="M48 63C43 44 43 24 48 16C53 24 53 44 48 63Z"
              fill="#3A7CA5"
              fill-opacity="0.24"
              stroke="currentColor"
              stroke-width="2"
            />
          </svg>
        }
        @case ('pothos') {
          <svg
            class="h-20 w-20 opacity-90"
            viewBox="0 0 96 96"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect
              x="31"
              y="32"
              width="34"
              height="24"
              rx="4"
              fill="#D49B42"
              fill-opacity="0.18"
              stroke="currentColor"
              stroke-width="2"
            />
            <path
              d="M39 32C34 22 25 22 23 32C28 34 35 34 39 32Z"
              fill="currentColor"
              fill-opacity="0.25"
              stroke="currentColor"
              stroke-width="2"
            />
            <path
              d="M52 32C55 20 65 18 70 28C64 33 56 34 52 32Z"
              fill="currentColor"
              fill-opacity="0.25"
              stroke="currentColor"
              stroke-width="2"
            />
            <path
              d="M36 56C30 66 28 74 33 82"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
            <path
              d="M31 66C24 65 21 71 25 76C30 75 32 71 31 66Z"
              fill="currentColor"
              fill-opacity="0.28"
              stroke="currentColor"
              stroke-width="1.8"
            />
            <path
              d="M60 56C65 65 66 72 62 79"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
            <path
              d="M63 65C70 64 73 70 69 75C64 74 62 70 63 65Z"
              fill="currentColor"
              fill-opacity="0.28"
              stroke="currentColor"
              stroke-width="1.8"
            />
          </svg>
        }
        @case ('sansevieria') {
          <svg
            class="h-20 w-20 opacity-90"
            viewBox="0 0 96 96"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M33 62H63L59 82H37L33 62Z"
              fill="#C85A3B"
              fill-opacity="0.32"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              d="M41 62C37 47 36 32 39 20C43 32 45 47 45 62"
              fill="currentColor"
              fill-opacity="0.24"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              d="M46 62C46 42 47 24 50 14C53 24 54 42 52 62"
              fill="#D49B42"
              fill-opacity="0.26"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              d="M53 62C55 48 58 34 62 24C62 36 60 49 57 62"
              fill="currentColor"
              fill-opacity="0.24"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
          </svg>
        }
        @default {
          <svg
            class="h-20 w-20 opacity-90"
            viewBox="0 0 96 96"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M34 62H62L58 82H38L34 62Z"
              fill="#C85A3B"
              fill-opacity="0.28"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              d="M48 62V36"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
            <path
              d="M48 45C36 45 27 36 30 23C40 22 48 30 48 45Z"
              fill="currentColor"
              fill-opacity="0.24"
              stroke="currentColor"
              stroke-width="2"
            />
            <path
              d="M48 41C60 41 68 32 65 20C55 19 48 28 48 41Z"
              fill="#D49B42"
              fill-opacity="0.24"
              stroke="currentColor"
              stroke-width="2"
            />
          </svg>
        }
      }
    </div>
  `,
})
export class BotanicalAvatarComponent {
  readonly avatarKey = input<AvatarKey>('monstera');
  readonly alt = input<string>('Ilustración botánica de planta');
}
