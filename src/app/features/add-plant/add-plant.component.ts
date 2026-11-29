import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {Router, RouterLink} from '@angular/router';
import {PlantStoreService} from '../../core/services/plant-store.service';
import {
  AvatarKey,
  getTodayIsoDate,
  LIGHT_LEVELS,
  LightLevel,
  ROOM_CATEGORIES,
  SubstrateIngredient,
} from '../../domain/models/plant.model';
import {BotanicalAvatarComponent} from '../../shared/components/botanical-avatar/botanical-avatar.component';
import {SubstrateBuilderComponent} from '../../shared/components/substrate-builder/substrate-builder.component';

@Component({
  selector: 'app-add-plant',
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
    <section class="mx-auto max-w-3xl space-y-6 pb-10">
      <div class="border-b border-[#E2DDD2] pb-5 dark:border-[#1D2522]">
        <a
          routerLink="/"
          class="mb-2 inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[#5A635D] hover:text-[#1F5C4D] dark:text-[#9EA8A3] dark:hover:text-[#6CD4B2]"
        >
          <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">arrow_back</mat-icon>
          <span>Volver a Mis Plantas</span>
        </a>
        <h1 class="text-3xl font-semibold tracking-tight text-[#19221F] dark:text-[#F1EFEA] sm:text-4xl">
          Añadir Nueva Planta
        </h1>
        <p class="mt-1.5 text-sm text-[#5A635D] dark:text-[#9EA8A3]">
          Registra su ubicación, luz, humedad, mezcla de sustrato y frecuencias de cuidado.
        </p>
      </div>

      <form (ngSubmit)="submitPlant()" class="space-y-6">
        <!-- Identidad y Fotografía -->
        <div class="space-y-5 rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-6 dark:border-[#1D2522] dark:bg-[#0E1211]">
          <h2 class="text-lg font-semibold text-[#19221F] dark:text-[#F1EFEA]">
            Identificación e imagen
          </h2>

          <div class="grid grid-cols-1 gap-6 sm:grid-cols-[200px_1fr]">
            <!-- Selector visual foto / avatar -->
            <div class="space-y-3">
              <div
                class="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#E2DDD2] bg-[#ECE7DC] dark:border-[#1D2522] dark:bg-[#101514]"
              >
                @if (uploadedPhoto()) {
                  <img
                    [src]="uploadedPhoto()"
                    alt="Vista previa de tu planta"
                    referrerPolicy="no-referrer"
                    class="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    (click)="uploadedPhoto.set(undefined)"
                    class="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-[#FCFBF7]/90 text-[#19221F] shadow-xs hover:bg-white dark:bg-[#0E1211]/90 dark:text-[#F1EFEA]"
                    aria-label="Quitar foto subida"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">close</mat-icon>
                  </button>
                } @else {
                  <app-botanical-avatar
                    [avatarKey]="avatarKey"
                    alt="Avatar botánico por defecto"
                  />
                }
              </div>

              <label
                for="new-plant-photo"
                class="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-3 py-2 text-xs font-medium text-[#1F5C4D] hover:bg-[#EDE8DC] dark:border-[#1D2522] dark:bg-[#141A18] dark:text-[#6CD4B2] dark:hover:bg-[#1D2522]"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">upload</mat-icon>
                <span>{{ uploadedPhoto() ? 'Cambiar foto' : 'Subir foto' }}</span>
                <input
                  id="new-plant-photo"
                  type="file"
                  accept="image/*"
                  class="sr-only"
                  (change)="onFileSelected($event)"
                />
              </label>

              @if (!uploadedPhoto()) {
                <div class="flex flex-wrap gap-1.5">
                  @for (key of avatarOptions; track key.id) {
                    <button
                      type="button"
                      (click)="avatarKey = key.id"
                      class="rounded-lg border px-2 py-1 text-[11px] font-medium"
                      [class.border-[#1F5C4D]]="avatarKey === key.id"
                      [class.dark:border-[#6CD4B2]]="avatarKey === key.id"
                      [class.bg-[#1F5C4D]/10]="avatarKey === key.id"
                      [class.dark:bg-[#6CD4B2]/15]="avatarKey === key.id"
                      [class.text-[#1F5C4D]]="avatarKey === key.id"
                      [class.dark:text-[#6CD4B2]]="avatarKey === key.id"
                      [class.border-[#E2DDD2]]="avatarKey !== key.id"
                      [class.dark:border-[#1D2522]]="avatarKey !== key.id"
                      [class.text-[#5A635D]]="avatarKey !== key.id"
                      [class.dark:text-[#9EA8A3]]="avatarKey !== key.id"
                    >
                      {{ key.label }}
                    </button>
                  }
                </div>
              }
            </div>

            <!-- Campos de nombre -->
            <div class="space-y-4">
              <div>
                <label
                  for="common-name"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Nombre común *
                </label>
                <input
                  id="common-name"
                  name="commonName"
                  type="text"
                  required
                  [(ngModel)]="commonName"
                  placeholder="Ej. Costilla de Adán, Helecho de Boston"
                  class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>

              <div>
                <label
                  for="botanical-name"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Nombre botánico (opcional)
                </label>
                <input
                  id="botanical-name"
                  name="botanicalName"
                  type="text"
                  [(ngModel)]="botanicalName"
                  placeholder="Ej. Monstera adansonii"
                  class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm italic text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>

              <div>
                <label
                  for="plant-notes"
                  class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
                >
                  Notas iniciales (opcional)
                </label>
                <input
                  id="plant-notes"
                  name="notes"
                  type="text"
                  [(ngModel)]="notes"
                  placeholder="Ej. Comprada en vivero local, trasplante previsto en primavera"
                  class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Parámetros ambientales y frecuencias -->
        <div class="space-y-5 rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-6 dark:border-[#1D2522] dark:bg-[#0E1211]">
          <h2 class="text-lg font-semibold text-[#19221F] dark:text-[#F1EFEA]">
            Ubicación, luz y frecuencias
          </h2>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                for="room-category"
                class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
              >
                Habitación *
              </label>
              <select
                id="room-category"
                name="roomCategory"
                [(ngModel)]="roomCategory"
                class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
              >
                @for (room of roomCategories; track room) {
                  <option [value]="room">{{ room }}</option>
                }
              </select>
            </div>

            <div>
              <label
                for="exact-location"
                class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
              >
                Ubicación exacta en casa *
              </label>
              <input
                id="exact-location"
                name="location"
                type="text"
                required
                [(ngModel)]="location"
                placeholder="Ej. Salón - junto a ventana sur"
                class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
              />
            </div>
          </div>

          <!-- Nivel de luz -->
          <div>
            <span class="mb-2 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]">
              Nivel de luz recibida *
            </span>
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
              @for (level of lightLevels; track level) {
                <button
                  type="button"
                  (click)="lightLevel = level"
                  class="min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors"
                  [class.border-[#1F5C4D]]="lightLevel === level"
                  [class.dark:border-[#2C7A63]]="lightLevel === level"
                  [class.bg-[#1F5C4D]]="lightLevel === level"
                  [class.dark:bg-[#2C7A63]]="lightLevel === level"
                  [class.text-white]="lightLevel === level"
                  [class.border-[#DDD7C9]]="lightLevel !== level"
                  [class.dark:border-[#1D2522]]="lightLevel !== level"
                  [class.bg-white]="lightLevel !== level"
                  [class.dark:bg-[#141A18]]="lightLevel !== level"
                  [class.text-[#19221F]]="lightLevel !== level"
                  [class.dark:text-[#F1EFEA]]="lightLevel !== level"
                >
                  {{ level }}
                </button>
              }
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                for="humidity-pct"
                class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
              >
                Humedad media (%)
              </label>
              <input
                id="humidity-pct"
                name="humidityPercent"
                type="number"
                min="5"
                max="100"
                required
                [(ngModel)]="humidityPercent"
                class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 font-mono text-sm text-[#19221F] tabular-nums focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
              />
            </div>

            <div>
              <label
                for="water-freq"
                class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
              >
                Regar cada (días)
              </label>
              <input
                id="water-freq"
                name="wateringFrequencyDays"
                type="number"
                min="1"
                max="120"
                required
                [(ngModel)]="wateringFrequencyDays"
                class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 font-mono text-sm text-[#19221F] tabular-nums focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
              />
            </div>

            <div>
              <label
                for="fert-freq"
                class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
              >
                Fertilizar cada (días)
              </label>
              <input
                id="fert-freq"
                name="fertilizingFrequencyDays"
                type="number"
                min="1"
                max="365"
                required
                [(ngModel)]="fertilizingFrequencyDays"
                class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 font-mono text-sm text-[#19221F] tabular-nums focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                for="last-watered"
                class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
              >
                Último riego
              </label>
              <input
                id="last-watered"
                name="lastWateredAt"
                type="date"
                required
                [(ngModel)]="lastWateredAt"
                class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 font-mono text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
              />
            </div>

            <div>
              <label
                for="last-fertilized"
                class="mb-1.5 block text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]"
              >
                Última fertilización
              </label>
              <input
                id="last-fertilized"
                name="lastFertilizedAt"
                type="date"
                required
                [(ngModel)]="lastFertilizedAt"
                class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 font-mono text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#28332F] dark:bg-[#141A18] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
              />
            </div>
          </div>
        </div>

        <!-- Constructor de sustrato -->
        <div class="space-y-4 rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-6 dark:border-[#1D2522] dark:bg-[#0E1211]">
          <div>
            <h2 class="text-lg font-semibold text-[#19221F] dark:text-[#F1EFEA]">
              Composición del Sustrato
            </h2>
            <p class="mt-0.5 text-xs text-[#5A635D] dark:text-[#9EA8A3]">
              Ajusta los ingredientes de la mezcla hasta alcanzar exactamente el 100%.
            </p>
          </div>

          <app-substrate-builder
            [ingredients]="initialSubstrate"
            [alwaysEdit]="true"
            [allowToggleEdit]="false"
            (mixChange)="onSubstrateChange($event)"
          />
        </div>

        <!-- Botones finales -->
        <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <a
            routerLink="/"
            class="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-5 py-2.5 text-sm font-medium text-[#5A635D] hover:bg-[#EDE8DC] dark:border-[#1D2522] dark:bg-[#141A18] dark:text-[#9EA8A3] dark:hover:bg-[#1D2522]"
          >
            Cancelar
          </a>
          <button
            type="submit"
            [disabled]="!canSubmit() || submitting()"
            class="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#C85A3B] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AD4B2F] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#D46849] dark:hover:bg-[#E07657]"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">check</mat-icon>
            <span>{{ submitting() ? 'Guardando planta...' : 'Guardar planta' }}</span>
          </button>
        </div>
      </form>
    </section>
  `,
})
export class AddPlantComponent {
  private readonly store = inject(PlantStoreService);
  private readonly router = inject(Router);

  readonly lightLevels = LIGHT_LEVELS;
  readonly roomCategories = ROOM_CATEGORIES;
  readonly avatarOptions: {id: AvatarKey; label: string}[] = [
    {id: 'monstera', label: 'Monstera'},
    {id: 'ficus', label: 'Ficus'},
    {id: 'calathea', label: 'Calathea'},
    {id: 'pothos', label: 'Pothos'},
    {id: 'sansevieria', label: 'Sansevieria'},
  ];

  readonly initialSubstrate: SubstrateIngredient[] = [
    {id: 'init-1', name: 'Fibra de coco', percentage: 45, color: '#7D5A44'},
    {id: 'init-2', name: 'Perlita', percentage: 30, color: '#D49B42'},
    {id: 'init-3', name: 'Corteza de pino', percentage: 15, color: '#C85A3B'},
    {id: 'init-4', name: 'Humus de lombriz', percentage: 10, color: '#1F5C4D'},
  ];

  commonName = '';
  botanicalName = '';
  notes = '';
  roomCategory = 'Salón';
  location = '';
  lightLevel: LightLevel = 'Indirecta brillante';
  humidityPercent = 55;
  wateringFrequencyDays = 7;
  fertilizingFrequencyDays = 30;
  lastWateredAt = getTodayIsoDate();
  lastFertilizedAt = getTodayIsoDate();
  avatarKey: AvatarKey = 'monstera';

  readonly uploadedPhoto = signal<string | undefined>(undefined);
  readonly substrateMix = signal<SubstrateIngredient[]>(this.initialSubstrate);
  readonly substrateValid = signal<boolean>(true);
  readonly submitting = signal<boolean>(false);

  onSubstrateChange(event: {
    ingredients: SubstrateIngredient[];
    valid: boolean;
  }): void {
    this.substrateMix.set(event.ingredients);
    this.substrateValid.set(event.valid);
  }

  async onFileSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const compressed = await this.store.compressImageFile(file);
      this.uploadedPhoto.set(compressed);
    } catch {
      this.store.showToast('No se pudo leer la imagen seleccionada.', 'error');
    } finally {
      inputEl.value = '';
    }
  }

  canSubmit(): boolean {
    return (
      this.commonName.trim().length > 0 &&
      this.location.trim().length > 0 &&
      this.substrateValid()
    );
  }

  async submitPlant(): Promise<void> {
    if (!this.canSubmit() || this.submitting()) return;
    this.submitting.set(true);
    try {
      const created = await this.store.createPlant({
        commonName: this.commonName.trim(),
        botanicalName: this.botanicalName.trim() || undefined,
        location: this.location.trim(),
        roomCategory: this.roomCategory,
        lightLevel: this.lightLevel,
        humidityPercent: Math.min(
          100,
          Math.max(5, Math.round(Number(this.humidityPercent) || 55)),
        ),
        imageUrl: this.uploadedPhoto(),
        avatarKey: this.avatarKey,
        wateringFrequencyDays: Math.max(
          1,
          Math.round(Number(this.wateringFrequencyDays) || 7),
        ),
        fertilizingFrequencyDays: Math.max(
          1,
          Math.round(Number(this.fertilizingFrequencyDays) || 30),
        ),
        lastWateredAt: this.lastWateredAt || getTodayIsoDate(),
        lastFertilizedAt: this.lastFertilizedAt || getTodayIsoDate(),
        substrate: this.substrateMix().map((item) => ({
          ...item,
          name: item.name.trim(),
        })),
        notes: this.notes.trim() || undefined,
      });

      if (created) {
        await this.router.navigate(['/plantas', created.id]);
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
