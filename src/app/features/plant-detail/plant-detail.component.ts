import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {Router, RouterLink} from '@angular/router';
import {PlantStoreService} from '../../core/services/plant-store.service';
import {
  AvatarKey,
  CareLog,
  CareLogType,
  computePlantStatus,
  formatSpanishDate,
  getLastCareDate,
  getTodayIsoDate,
  LIGHT_LEVELS,
  LightLevel,
  ROOM_CATEGORIES,
  SubstrateIngredient,
} from '../../domain/models/plant.model';
import {BotanicalAvatarComponent} from '../../shared/components/botanical-avatar/botanical-avatar.component';
import {SubstrateBuilderComponent} from '../../shared/components/substrate-builder/substrate-builder.component';

type LogFilter = 'all' | CareLogType;

@Component({
  selector: 'app-plant-detail',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    MatIconModule,
    BotanicalAvatarComponent,
    SubstrateBuilderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-8 pb-10">
      <!-- Barra superior contextual -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <a
          routerLink="/"
          class="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#5A635D] transition-colors hover:text-[#1F5C4D] dark:text-[#9EA8A3] dark:hover:text-[#6CD4B2]"
        >
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">arrow_back</mat-icon>
          <span>Mis Plantas</span>
        </a>

        @if (plant()) {
          @if (!confirmingDelete()) {
            <button
              type="button"
              (click)="confirmingDelete.set(true)"
              class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#5A635D] transition-colors hover:bg-[#C85A3B]/10 hover:text-[#C85A3B] dark:text-[#9EA8A3] dark:hover:text-[#E88367]"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">delete_outline</mat-icon>
              <span>Eliminar planta</span>
            </button>
          } @else {
            <div class="flex items-center gap-2">
              <span class="text-xs text-[#C85A3B] dark:text-[#E88367]">¿Eliminar definitivamente?</span>
              <button
                type="button"
                (click)="deleteCurrentPlant()"
                class="min-h-[36px] rounded-lg bg-[#C85A3B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#AD4B2F]"
              >
                Sí, eliminar
              </button>
              <button
                type="button"
                (click)="confirmingDelete.set(false)"
                class="min-h-[36px] rounded-lg border border-[#DDD7C9] bg-[#FCFBF7] px-3 py-1.5 text-xs font-medium text-[#5A635D] dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#9EA8A3]"
              >
                Cancelar
              </button>
            </div>
          }
        }
      </div>

      @if (loadingDetail()) {
        <div class="rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-8 dark:border-[#2B3532] dark:bg-[#1A211F]">
          <div class="h-8 w-1/3 animate-pulse rounded bg-[#EAE5D9] dark:bg-[#242D2A]"></div>
          <div class="mt-4 h-4 w-1/2 animate-pulse rounded bg-[#EAE5D9] dark:bg-[#242D2A]"></div>
        </div>
      } @else if (!plant(); as _notFound) {
        <div
          class="rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] px-6 py-12 text-center dark:border-[#2B3532] dark:bg-[#1A211F]"
        >
          <h1 class="text-2xl font-semibold text-[#19221F] dark:text-[#F1EFEA]">
            Planta no encontrada
          </h1>
          <p class="mt-2 text-sm text-[#5A635D] dark:text-[#9EA8A3]">
            Es posible que haya sido eliminada o el enlace ya no exista.
          </p>
          <a
            routerLink="/"
            class="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-[#1F5C4D] px-5 py-2.5 text-sm font-medium text-white dark:bg-[#2C7A63]"
          >
            Volver a Mis Plantas
          </a>
        </div>
      } @else {
        @let p = plant()!;
        @let status = statusSummary()!;

        <!-- Cabecera + Acciones Rápidas -->
        <section
          class="overflow-hidden rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] dark:border-[#2B3532] dark:bg-[#1A211F] lg:grid lg:grid-cols-[360px_1fr] lg:items-stretch"
        >
          <div class="relative aspect-[4/3] w-full bg-[#ECE7DC] dark:bg-[#1E2724] lg:aspect-auto lg:h-full lg:min-h-[280px]">
            @if (p.imageUrl && !imageBroken()) {
              <img
                [src]="p.imageUrl"
                [alt]="p.commonName"
                referrerPolicy="no-referrer"
                (error)="imageBroken.set(true)"
                class="h-full w-full object-cover"
              />
            } @else {
              <app-botanical-avatar
                [avatarKey]="p.avatarKey"
                [alt]="p.commonName"
              />
            }

            <label
              for="detail-photo-upload"
              class="absolute bottom-3 right-3 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#FCFBF7]/95 px-3 py-1.5 text-xs font-medium text-[#19221F] shadow-sm backdrop-blur-sm transition-colors hover:bg-white dark:bg-[#1A211F]/90 dark:text-[#F1EFEA] dark:hover:bg-[#222B28]"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">photo_camera</mat-icon>
              <span>Cambiar foto</span>
              <input
                id="detail-photo-upload"
                type="file"
                accept="image/*"
                class="sr-only"
                (change)="onPhotoSelected($event)"
              />
            </label>
          </div>

          <div class="flex flex-col justify-between p-6 sm:p-8">
            <div>
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h1 class="text-3xl font-semibold text-[#19221F] dark:text-[#F1EFEA] sm:text-4xl">
                    {{ p.commonName }}
                  </h1>
                  @if (p.botanicalName) {
                    <p class="mt-1 text-sm italic text-[#5A635D] dark:text-[#9EA8A3]">
                      {{ p.botanicalName }}
                    </p>
                  }
                </div>

                <div
                  class="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums"
                  [class.text-[#C85A3B]]="
                    status.urgency === 'overdue' || status.urgency === 'today'
                  "
                  [class.dark:text-[#E88367]]="
                    status.urgency === 'overdue' || status.urgency === 'today'
                  "
                  [class.text-[#B8731E]]="status.urgency === 'soon'"
                  [class.dark:text-[#E5A44D]]="status.urgency === 'soon'"
                  [class.text-[#1F5C4D]]="status.urgency === 'healthy'"
                  [class.dark:text-[#6CD4B2]]="status.urgency === 'healthy'"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">
                    {{
                      status.primaryType === 'fertilizing'
                        ? 'spa'
                        : status.urgency === 'overdue'
                          ? 'warning_amber'
                          : 'water_drop'
                    }}
                  </mat-icon>
                  <span>{{ status.label }}</span>
                </div>
              </div>

              <div
                class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#5A635D] tabular-nums dark:text-[#9EA8A3]"
              >
                <span>{{ p.location }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ p.lightLevel }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ p.humidityPercent }}% humedad</span>
              </div>

              <div
                class="mt-4 grid grid-cols-2 gap-4 border-t border-[#ECE7DC] pt-4 text-sm dark:border-[#2B3532] sm:max-w-lg"
              >
                <div>
                  <span class="block text-xs text-[#5A635D] dark:text-[#9EA8A3]">Próximo riego</span>
                  <span class="mt-0.5 block font-medium text-[#19221F] tabular-nums dark:text-[#F1EFEA]">
                    {{ formatDate(status.nextWateringDate) }}
                  </span>
                </div>
                <div>
                  <span class="block text-xs text-[#5A635D] dark:text-[#9EA8A3]">Próxima fertilización</span>
                  <span class="mt-0.5 block font-medium text-[#19221F] tabular-nums dark:text-[#F1EFEA]">
                    {{ formatDate(status.nextFertilizingDate) }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Botones de acción rápida en la parte superior -->
            <div class="mt-6 flex flex-wrap gap-2.5 border-t border-[#ECE7DC] pt-5 dark:border-[#2B3532]">
              <button
                type="button"
                [disabled]="actionBusy()"
                (click)="quickWatering()"
                class="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2A6F82] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#215968] disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-[#3A8CA3] dark:hover:bg-[#479EB7]"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">water_drop</mat-icon>
                <span>Registrar Riego</span>
              </button>

              <button
                type="button"
                (click)="openLogModal('fertilizing')"
                class="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-4 py-2.5 text-sm font-medium text-[#19221F] transition-colors hover:border-[#C67D2E] hover:text-[#9E601D] whitespace-nowrap shrink-0 dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:hover:border-[#E5A44D] dark:hover:text-[#E5A44D]"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none text-[#C67D2E] dark:text-[#E5A44D]" aria-hidden="true">spa</mat-icon>
                <span>Registrar Fertilización</span>
              </button>

              <button
                type="button"
                (click)="openLogModal('medication')"
                class="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-4 py-2.5 text-sm font-medium text-[#19221F] transition-colors hover:border-[#C85A3B] hover:text-[#C85A3B] whitespace-nowrap shrink-0 dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:hover:border-[#E88367] dark:hover:text-[#E88367]"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none text-[#C85A3B] dark:text-[#E88367]" aria-hidden="true">healing</mat-icon>
                <span>Registrar Medicación</span>
              </button>
            </div>
          </div>
        </section>

        <!-- Parámetros Ambientales y Frecuencias -->
        <section class="rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-6 dark:border-[#2B3532] dark:bg-[#1A211F] sm:p-8">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE7DC] pb-4 dark:border-[#2B3532]">
            <div>
              <h2 class="text-xl font-semibold text-[#19221F] dark:text-[#F1EFEA]">
                Parámetros Ambientales y Frecuencias
              </h2>
              <p class="mt-0.5 text-xs text-[#5A635D] dark:text-[#9EA8A3]">
                Condiciones del espacio en casa y cadencia estimada de cuidados
              </p>
            </div>

            @if (!editingEnv()) {
              <button
                type="button"
                (click)="startEditEnv()"
                class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-4 py-2 text-xs font-medium text-[#1F5C4D] hover:bg-[#EDE8DC] whitespace-nowrap shrink-0 dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#6CD4B2] dark:hover:bg-[#2B3532]"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">edit</mat-icon>
                <span>Editar parámetros</span>
              </button>
            }
          </div>

          @if (!editingEnv()) {
            <div class="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <span class="block text-xs text-[#5A635D] dark:text-[#9EA8A3]">Ubicación en casa</span>
                <p class="mt-1 text-sm font-semibold text-[#19221F] dark:text-[#F1EFEA]">
                  {{ p.location }}
                </p>
                <p class="mt-0.5 text-xs text-[#5A635D] dark:text-[#9EA8A3]">Zona: {{ p.roomCategory }}</p>
              </div>

              <div>
                <span class="block text-xs text-[#5A635D] dark:text-[#9EA8A3]">Nivel de luz recibida</span>
                <p class="mt-1 text-sm font-semibold text-[#19221F] dark:text-[#F1EFEA]">
                  {{ p.lightLevel }}
                </p>
              </div>

              <div>
                <span class="block text-xs text-[#5A635D] dark:text-[#9EA8A3]">Humedad media del espacio</span>
                <p class="mt-1 font-mono text-lg font-semibold text-[#2A6F82] tabular-nums dark:text-[#63B3ED]">
                  {{ p.humidityPercent }}%
                </p>
              </div>

              <div>
                <span class="block text-xs text-[#5A635D] dark:text-[#9EA8A3]">Frecuencias configuradas</span>
                <p class="mt-1 text-sm text-[#19221F] tabular-nums dark:text-[#F1EFEA]">
                  Riego cada <strong class="font-mono">{{ p.wateringFrequencyDays }}</strong> días
                </p>
                <p class="mt-0.5 text-sm text-[#19221F] tabular-nums dark:text-[#F1EFEA]">
                  Abono cada <strong class="font-mono">{{ p.fertilizingFrequencyDays }}</strong> días
                </p>
              </div>
            </div>

            @if (p.notes) {
              <div class="mt-5 border-t border-[#ECE7DC] pt-4 text-sm text-[#5A635D] dark:border-[#2B3532] dark:text-[#9EA8A3]">
                <span class="font-medium text-[#19221F] dark:text-[#F1EFEA]">Notas de cultivo:</span>
                {{ p.notes }}
              </div>
            }
          } @else {
            <form
              (ngSubmit)="saveEnv()"
              class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <div>
                <label
                  for="edit-location"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Ubicación exacta
                </label>
                <input
                  id="edit-location"
                  name="location"
                  type="text"
                  required
                  [(ngModel)]="envForm.location"
                  class="min-h-[42px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>

              <div>
                <label
                  for="edit-room"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Habitación
                </label>
                <select
                  id="edit-room"
                  name="roomCategory"
                  [(ngModel)]="envForm.roomCategory"
                  class="min-h-[42px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                >
                  @for (room of roomCategories; track room) {
                    <option [value]="room">{{ room }}</option>
                  }
                </select>
              </div>

              <div>
                <label
                  for="edit-light"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Nivel de luz recibida
                </label>
                <select
                  id="edit-light"
                  name="lightLevel"
                  [(ngModel)]="envForm.lightLevel"
                  class="min-h-[42px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                >
                  @for (level of lightLevels; track level) {
                    <option [value]="level">{{ level }}</option>
                  }
                </select>
              </div>

              <div>
                <label
                  for="edit-humidity"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Humedad media (%)
                </label>
                <input
                  id="edit-humidity"
                  name="humidityPercent"
                  type="number"
                  min="5"
                  max="100"
                  required
                  [(ngModel)]="envForm.humidityPercent"
                  class="min-h-[42px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 font-mono text-sm text-[#19221F] tabular-nums focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>

              <div>
                <label
                  for="edit-water-freq"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Frecuencia de riego (cada X días)
                </label>
                <input
                  id="edit-water-freq"
                  name="wateringFrequencyDays"
                  type="number"
                  min="1"
                  max="120"
                  required
                  [(ngModel)]="envForm.wateringFrequencyDays"
                  class="min-h-[42px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 font-mono text-sm text-[#19221F] tabular-nums focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>

              <div>
                <label
                  for="edit-fert-freq"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Frecuencia de fertilización (cada X días)
                </label>
                <input
                  id="edit-fert-freq"
                  name="fertilizingFrequencyDays"
                  type="number"
                  min="1"
                  max="365"
                  required
                  [(ngModel)]="envForm.fertilizingFrequencyDays"
                  class="min-h-[42px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 font-mono text-sm text-[#19221F] tabular-nums focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>

              <div class="sm:col-span-2 lg:col-span-3">
                <label
                  for="edit-notes"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Notas generales
                </label>
                <input
                  id="edit-notes"
                  name="notes"
                  type="text"
                  [(ngModel)]="envForm.notes"
                  placeholder="Observaciones sobre ubicación, agua o rotación..."
                  class="min-h-[42px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>

              <div class="flex flex-wrap items-center justify-between gap-3 pt-2 sm:col-span-2 lg:col-span-3">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs text-[#5A635D] dark:text-[#9EA8A3]">Avatar si no hay foto:</span>
                  @for (key of avatarKeys; track key) {
                    <button
                      type="button"
                      (click)="envForm.avatarKey = key"
                      class="rounded-lg border px-2.5 py-1 text-xs capitalize"
                      [class.border-[#1F5C4D]]="envForm.avatarKey === key"
                      [class.dark:border-[#6CD4B2]]="envForm.avatarKey === key"
                      [class.bg-[#1F5C4D]/10]="envForm.avatarKey === key"
                      [class.dark:bg-[#6CD4B2]/15]="envForm.avatarKey === key"
                      [class.text-[#1F5C4D]]="envForm.avatarKey === key"
                      [class.dark:text-[#6CD4B2]]="envForm.avatarKey === key"
                      [class.border-[#E2DDD2]]="envForm.avatarKey !== key"
                      [class.dark:border-[#2B3532]]="envForm.avatarKey !== key"
                      [class.text-[#5A635D]]="envForm.avatarKey !== key"
                      [class.dark:text-[#9EA8A3]]="envForm.avatarKey !== key"
                    >
                      {{ key }}
                    </button>
                  }
                </div>

                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    (click)="editingEnv.set(false)"
                    class="min-h-[42px] rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-4 py-2 text-sm font-medium text-[#5A635D] dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#9EA8A3]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    [disabled]="savingEnv()"
                    class="min-h-[42px] rounded-xl bg-[#1F5C4D] px-5 py-2 text-sm font-medium text-white hover:bg-[#18483C] disabled:opacity-50 dark:bg-[#2C7A63] dark:hover:bg-[#348F74]"
                  >
                    {{ savingEnv() ? 'Guardando...' : 'Guardar cambios' }}
                  </button>
                </div>
              </div>
            </form>
          }
        </section>

        <!-- Composición del Sustrato -->
        <section class="rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-6 dark:border-[#2B3532] dark:bg-[#1A211F] sm:p-8">
          <div class="mb-5 border-b border-[#ECE7DC] pb-4 dark:border-[#2B3532]">
            <h2 class="text-xl font-semibold text-[#19221F] dark:text-[#F1EFEA]">
              Composición del Sustrato
            </h2>
            <p class="mt-0.5 text-xs text-[#5A635D] dark:text-[#9EA8A3]">
              Mezcla exacta por porcentajes (validada siempre al 100%)
            </p>
          </div>

          <app-substrate-builder
            [ingredients]="p.substrate"
            [saving]="savingSubstrate()"
            (saveMix)="saveSubstrate($event)"
          />
        </section>

        <!-- Bitácora e Historial de Cuidados -->
        <section class="rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-6 dark:border-[#2B3532] dark:bg-[#1A211F] sm:p-8">
          <div
            class="flex flex-col gap-4 border-b border-[#ECE7DC] pb-4 dark:border-[#2B3532] sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <h2 class="text-xl font-semibold text-[#19221F] dark:text-[#F1EFEA]">
                Bitácora e Historial de Cuidados
              </h2>
              <p class="mt-0.5 text-xs text-[#5A635D] tabular-nums dark:text-[#9EA8A3]">
                Último riego: {{ formatDate(lastWatered()) }} · Última fertilización:
                {{ formatDate(lastFertilized()) }}
              </p>
            </div>

            <!-- Filtros cronológicos -->
            <div
              class="flex flex-wrap items-center gap-1 rounded-xl bg-[#EDE8DC] p-1 dark:bg-[#141A19]"
              role="tablist"
              aria-label="Filtrar bitácora de cuidados"
            >
              @for (tab of logTabs; track tab.key) {
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="logFilter() === tab.key"
                  (click)="logFilter.set(tab.key)"
                  class="min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums"
                  [class.bg-[#FCFBF7]]="logFilter() === tab.key"
                  [class.dark:bg-[#222B28]]="logFilter() === tab.key"
                  [class.text-[#19221F]]="logFilter() === tab.key"
                  [class.dark:text-[#F1EFEA]]="logFilter() === tab.key"
                  [class.shadow-xs]="logFilter() === tab.key"
                  [class.text-[#5A635D]]="logFilter() !== tab.key"
                  [class.dark:text-[#9EA8A3]]="logFilter() !== tab.key"
                >
                  {{ tab.label }} ({{ countLogs(tab.key) }})
                </button>
              }
            </div>
          </div>

          @if (filteredLogs().length === 0) {
            <div class="py-10 text-center text-sm text-[#5A635D] dark:text-[#9EA8A3]">
              No hay registros en esta categoría todavía. Usa los botones de acción rápida arriba para anotar el primer cuidado.
            </div>
          } @else {
            <div class="divide-y divide-[#ECE7DC] dark:divide-[#2B3532]">
              @for (log of filteredLogs(); track log.id) {
                <div
                  class="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div class="flex items-start gap-3">
                    <div
                      class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      [class.bg-[#2A6F82]/14]="log.type === 'watering'"
                      [class.dark:bg-[#63B3ED]/15]="log.type === 'watering'"
                      [class.text-[#2A6F82]]="log.type === 'watering'"
                      [class.dark:text-[#63B3ED]]="log.type === 'watering'"
                      [class.bg-[#C67D2E]/15]="log.type === 'fertilizing'"
                      [class.dark:bg-[#E5A44D]/15]="log.type === 'fertilizing'"
                      [class.text-[#9E601D]]="log.type === 'fertilizing'"
                      [class.dark:text-[#E5A44D]]="log.type === 'fertilizing'"
                      [class.bg-[#C85A3B]/15]="log.type === 'medication'"
                      [class.dark:bg-[#E88367]/15]="log.type === 'medication'"
                      [class.text-[#C85A3B]]="log.type === 'medication'"
                      [class.dark:text-[#E88367]]="log.type === 'medication'"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">
                        {{
                          log.type === 'watering'
                            ? 'water_drop'
                            : log.type === 'fertilizing'
                              ? 'spa'
                              : 'healing'
                        }}
                      </mat-icon>
                    </div>

                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span class="text-sm font-semibold text-[#19221F] dark:text-[#F1EFEA]">
                          {{ logTypeTitle(log.type) }}
                        </span>
                        <span aria-hidden="true" class="text-[#9AA39C]">·</span>
                        <span class="font-mono text-xs text-[#5A635D] tabular-nums dark:text-[#9EA8A3]">
                          {{ formatDate(log.performedAt) }}
                        </span>
                      </div>

                      @if (log.type === 'fertilizing' && log.fertilizerName) {
                        <p class="mt-1 text-sm font-medium text-[#2A3631] dark:text-[#D9DEDB]">
                          Fertilizante: {{ log.fertilizerName }}
                        </p>
                      }

                      @if (log.type === 'medication') {
                        <div class="mt-1 space-y-0.5 text-sm text-[#2A3631] dark:text-[#D9DEDB]">
                          @if (log.pestOrIssue) {
                            <p>
                              <span class="text-[#5A635D] dark:text-[#9EA8A3]">Problema / plaga:</span>
                              {{ log.pestOrIssue }}
                            </p>
                          }
                          @if (log.productName || log.dosage) {
                            <p>
                              <span class="text-[#5A635D] dark:text-[#9EA8A3]">Tratamiento:</span>
                              {{ log.productName || 'Producto aplicado' }}
                              @if (log.dosage) {
                                <span class="text-[#5A635D] dark:text-[#9EA8A3]"> · Dosis: {{ log.dosage }}</span>
                              }
                            </p>
                          }
                        </div>
                      }

                      @if (log.notes) {
                        <p class="mt-1 text-sm text-[#5A635D] dark:text-[#9EA8A3]">
                          {{ log.notes }}
                        </p>
                      }
                    </div>
                  </div>

                  <button
                    type="button"
                    (click)="removeLog(log.id)"
                    class="self-end rounded-lg px-2.5 py-1.5 text-xs text-[#7F8782] transition-colors hover:bg-[#C85A3B]/10 hover:text-[#C85A3B] dark:text-[#9EA8A3] dark:hover:text-[#E88367] sm:self-start"
                    aria-label="Eliminar registro de la bitácora"
                  >
                    Eliminar
                  </button>
                </div>
              }
            </div>
          }
        </section>
      }

      <!-- Modal para Registrar Fertilización o Medicación -->
      @if (activeLogModal(); as modalType) {
        <div
          class="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="
            modalType === 'fertilizing'
              ? 'Registrar fertilización'
              : 'Registrar medicación'
          "
        >
          <div
            class="w-full max-w-lg rounded-t-3xl border border-[#E2DDD2] bg-[#FCFBF7] p-6 dark:border-[#2B3532] dark:bg-[#1A211F] sm:rounded-2xl"
          >
            <div class="flex items-center justify-between border-b border-[#ECE7DC] pb-3 dark:border-[#2B3532]">
              <h3 class="font-editorial text-xl font-semibold text-[#19221F] dark:text-[#F1EFEA]">
                {{
                  modalType === 'fertilizing'
                    ? 'Registrar Fertilización'
                    : 'Registrar Medicación o Tratamiento'
                }}
              </h3>
              <button
                type="button"
                (click)="closeLogModal()"
                class="flex h-10 w-10 items-center justify-center rounded-xl text-[#5A635D] hover:bg-[#EDE8DC] dark:text-[#9EA8A3] dark:hover:bg-[#222B28]"
                aria-label="Cerrar ventana"
              >
                <mat-icon class="!text-[20px] !w-5 !h-5 leading-none" aria-hidden="true">close</mat-icon>
              </button>
            </div>

            <form (ngSubmit)="submitLogModal()" class="mt-4 space-y-4">
              <div>
                <label
                  for="log-date"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Fecha de aplicación
                </label>
                <input
                  id="log-date"
                  name="performedAt"
                  type="date"
                  required
                  [(ngModel)]="logForm.performedAt"
                  class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 font-mono text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>

              @if (modalType === 'fertilizing') {
                <div>
                  <label
                    for="log-fertilizer"
                    class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                  >
                    Nombre del fertilizante *
                  </label>
                  <input
                    id="log-fertilizer"
                    name="fertilizerName"
                    type="text"
                    required
                    [(ngModel)]="logForm.fertilizerName"
                    placeholder="Ej. Abono líquido plantas verdes NPK 7-3-5"
                    class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                  />
                </div>
              } @else {
                <div>
                  <label
                    for="log-pest"
                    class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                  >
                    Problema o plaga tratada *
                  </label>
                  <input
                    id="log-pest"
                    name="pestOrIssue"
                    type="text"
                    required
                    [(ngModel)]="logForm.pestOrIssue"
                    placeholder="Ej. Cochinilla algodonosa, oídio, trips"
                    class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                  />
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      for="log-product"
                      class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                    >
                      Producto aplicado *
                    </label>
                    <input
                      id="log-product"
                      name="productName"
                      type="text"
                      required
                      [(ngModel)]="logForm.productName"
                      placeholder="Ej. Aceite de Neem"
                      class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                    />
                  </div>
                  <div>
                    <label
                      for="log-dosage"
                      class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                    >
                      Dosis *
                    </label>
                    <input
                      id="log-dosage"
                      name="dosage"
                      type="text"
                      required
                      [(ngModel)]="logForm.dosage"
                      placeholder="Ej. 5 ml / litro de agua"
                      class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                    />
                  </div>
                </div>
              }

              <div>
                <label
                  for="log-notes"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Notas adicionales
                </label>
                <textarea
                  id="log-notes"
                  name="notes"
                  rows="3"
                  [(ngModel)]="logForm.notes"
                  placeholder="Observaciones sobre estado de las hojas, dilución o evolución..."
                  class="w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2.5 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                ></textarea>
              </div>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="closeLogModal()"
                  class="min-h-[44px] rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-4 py-2 text-sm font-medium text-[#5A635D] dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#9EA8A3]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  [disabled]="actionBusy() || !isModalFormValid()"
                  class="min-h-[44px] rounded-xl bg-[#C85A3B] px-5 py-2 text-sm font-medium text-white hover:bg-[#AD4B2F] disabled:opacity-50 dark:bg-[#D46849] dark:hover:bg-[#E07657]"
                >
                  {{ actionBusy() ? 'Guardando...' : 'Guardar registro' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }
    </div>
  `,
})
export class PlantDetailComponent {
  readonly id = input.required<string>();
  private readonly store = inject(PlantStoreService);
  private readonly router = inject(Router);

  readonly lightLevels = LIGHT_LEVELS;
  readonly roomCategories = ROOM_CATEGORIES;
  readonly avatarKeys: AvatarKey[] = [
    'monstera',
    'ficus',
    'calathea',
    'pothos',
    'sansevieria',
  ];

  readonly logTabs: {key: LogFilter; label: string}[] = [
    {key: 'all', label: 'Todos'},
    {key: 'watering', label: 'Riegos'},
    {key: 'fertilizing', label: 'Fertilizaciones'},
    {key: 'medication', label: 'Medicaciones'},
  ];

  readonly loadingDetail = signal<boolean>(false);
  readonly imageBroken = signal<boolean>(false);
  readonly actionBusy = signal<boolean>(false);
  readonly editingEnv = signal<boolean>(false);
  readonly savingEnv = signal<boolean>(false);
  readonly savingSubstrate = signal<boolean>(false);
  readonly confirmingDelete = signal<boolean>(false);
  readonly logFilter = signal<LogFilter>('all');
  readonly activeLogModal = signal<'fertilizing' | 'medication' | null>(null);

  envForm: {
    location: string;
    roomCategory: string;
    lightLevel: LightLevel;
    humidityPercent: number;
    wateringFrequencyDays: number;
    fertilizingFrequencyDays: number;
    avatarKey: AvatarKey;
    notes: string;
  } = {
    location: '',
    roomCategory: 'Salón',
    lightLevel: 'Indirecta brillante',
    humidityPercent: 50,
    wateringFrequencyDays: 7,
    fertilizingFrequencyDays: 30,
    avatarKey: 'monstera',
    notes: '',
  };

  logForm = {
    performedAt: getTodayIsoDate(),
    fertilizerName: '',
    pestOrIssue: '',
    productName: '',
    dosage: '',
    notes: '',
  };

  readonly plant = computed(() => this.store.getPlantById(this.id()));

  readonly statusSummary = computed(() => {
    const p = this.plant();
    return p ? computePlantStatus(p, getTodayIsoDate()) : null;
  });

  readonly lastWatered = computed(() => {
    const p = this.plant();
    return p ? getLastCareDate(p, 'watering') : '';
  });

  readonly lastFertilized = computed(() => {
    const p = this.plant();
    return p ? getLastCareDate(p, 'fertilizing') : '';
  });

  readonly filteredLogs = computed<CareLog[]>(() => {
    const p = this.plant();
    if (!p) return [];
    const filter = this.logFilter();
    const sorted = [...p.careLogs].sort((a, b) =>
      b.performedAt.localeCompare(a.performedAt),
    );
    return filter === 'all'
      ? sorted
      : sorted.filter((item) => item.type === filter);
  });

  constructor() {
    effect(() => {
      const plantId = this.id();
      this.imageBroken.set(false);
      this.confirmingDelete.set(false);
      this.editingEnv.set(false);
      if (plantId && !this.store.getPlantById(plantId)) {
        this.loadingDetail.set(true);
        void this.store.fetchPlant(plantId).finally(() => {
          this.loadingDetail.set(false);
        });
      }
    });
  }

  formatDate(iso: string): string {
    return formatSpanishDate(iso);
  }

  countLogs(filter: LogFilter): number {
    const p = this.plant();
    if (!p) return 0;
    if (filter === 'all') return p.careLogs.length;
    return p.careLogs.filter((l) => l.type === filter).length;
  }

  logTypeTitle(type: CareLogType): string {
    switch (type) {
      case 'watering':
        return 'Riego';
      case 'fertilizing':
        return 'Fertilización';
      case 'medication':
        return 'Medicación / Tratamiento';
    }
  }

  async quickWatering(): Promise<void> {
    const p = this.plant();
    if (!p || this.actionBusy()) return;
    this.actionBusy.set(true);
    try {
      await this.store.addCareLog(p.id, {
        type: 'watering',
        performedAt: getTodayIsoDate(),
        notes: 'Riego rápido registrado desde ficha',
      });
    } finally {
      this.actionBusy.set(false);
    }
  }

  openLogModal(type: 'fertilizing' | 'medication'): void {
    this.logForm = {
      performedAt: getTodayIsoDate(),
      fertilizerName: '',
      pestOrIssue: '',
      productName: '',
      dosage: '',
      notes: '',
    };
    this.activeLogModal.set(type);
  }

  closeLogModal(): void {
    this.activeLogModal.set(null);
  }

  isModalFormValid(): boolean {
    const type = this.activeLogModal();
    if (!this.logForm.performedAt) return false;
    if (type === 'fertilizing') {
      return this.logForm.fertilizerName.trim().length > 0;
    }
    if (type === 'medication') {
      return (
        this.logForm.pestOrIssue.trim().length > 0 &&
        this.logForm.productName.trim().length > 0 &&
        this.logForm.dosage.trim().length > 0
      );
    }
    return false;
  }

  async submitLogModal(): Promise<void> {
    const p = this.plant();
    const type = this.activeLogModal();
    if (!p || !type || !this.isModalFormValid() || this.actionBusy()) return;

    this.actionBusy.set(true);
    try {
      await this.store.addCareLog(p.id, {
        type,
        performedAt: this.logForm.performedAt,
        fertilizerName:
          type === 'fertilizing' ? this.logForm.fertilizerName.trim() : undefined,
        pestOrIssue:
          type === 'medication' ? this.logForm.pestOrIssue.trim() : undefined,
        productName:
          type === 'medication' ? this.logForm.productName.trim() : undefined,
        dosage: type === 'medication' ? this.logForm.dosage.trim() : undefined,
        notes: this.logForm.notes.trim() || undefined,
      });
      this.activeLogModal.set(null);
    } finally {
      this.actionBusy.set(false);
    }
  }

  startEditEnv(): void {
    const p = this.plant();
    if (!p) return;
    this.envForm = {
      location: p.location,
      roomCategory: p.roomCategory,
      lightLevel: p.lightLevel,
      humidityPercent: p.humidityPercent,
      wateringFrequencyDays: p.wateringFrequencyDays,
      fertilizingFrequencyDays: p.fertilizingFrequencyDays,
      avatarKey: p.avatarKey,
      notes: p.notes ?? '',
    };
    this.editingEnv.set(true);
  }

  async saveEnv(): Promise<void> {
    const p = this.plant();
    if (!p || this.savingEnv()) return;
    this.savingEnv.set(true);
    try {
      const updated = await this.store.updatePlant(
        p.id,
        {
          location: this.envForm.location.trim(),
          roomCategory: this.envForm.roomCategory,
          lightLevel: this.envForm.lightLevel,
          humidityPercent: Math.min(
            100,
            Math.max(5, Math.round(Number(this.envForm.humidityPercent) || 50)),
          ),
          wateringFrequencyDays: Math.max(
            1,
            Math.round(Number(this.envForm.wateringFrequencyDays) || 7),
          ),
          fertilizingFrequencyDays: Math.max(
            1,
            Math.round(Number(this.envForm.fertilizingFrequencyDays) || 30),
          ),
          avatarKey: this.envForm.avatarKey,
          notes: this.envForm.notes.trim(),
        },
        'Parámetros ambientales y frecuencias actualizados.',
      );
      if (updated) {
        this.editingEnv.set(false);
      }
    } finally {
      this.savingEnv.set(false);
    }
  }

  async saveSubstrate(ingredients: SubstrateIngredient[]): Promise<void> {
    const p = this.plant();
    if (!p || this.savingSubstrate()) return;
    this.savingSubstrate.set(true);
    try {
      await this.store.updatePlant(
        p.id,
        {substrate: ingredients},
        'Composición del sustrato actualizada.',
      );
    } finally {
      this.savingSubstrate.set(false);
    }
  }

  async onPhotoSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    const p = this.plant();
    if (!file || !p) return;

    try {
      const compressed = await this.store.compressImageFile(file);
      this.imageBroken.set(false);
      await this.store.updatePlant(
        p.id,
        {imageUrl: compressed},
        'Fotografía actualizada.',
      );
    } catch {
      this.store.showToast('No se pudo procesar la imagen seleccionada.', 'error');
    } finally {
      inputEl.value = '';
    }
  }

  async removeLog(logId: string): Promise<void> {
    const p = this.plant();
    if (!p) return;
    await this.store.deleteCareLog(p.id, logId);
  }

  async deleteCurrentPlant(): Promise<void> {
    const p = this.plant();
    if (!p) return;
    const ok = await this.store.deletePlant(p.id);
    if (ok) {
      await this.router.navigateByUrl('/');
    }
  }
}
