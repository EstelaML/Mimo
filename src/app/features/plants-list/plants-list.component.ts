import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';
import {PlantStoreService} from '../../core/services/plant-store.service';
import {
  computePlantStatus,
  getTodayIsoDate,
  Plant,
  PlantStatusSummary,
} from '../../domain/models/plant.model';
import {BotanicalAvatarComponent} from '../../shared/components/botanical-avatar/botanical-avatar.component';

interface PlantCardItem {
  plant: Plant;
  status: PlantStatusSummary;
}

@Component({
  selector: 'app-plants-list',
  standalone: true,
  imports: [FormsModule, RouterLink, MatIconModule, BotanicalAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6 pb-8">
      <!-- Encabezado editorial limpio -->
      <div
        class="flex flex-col gap-4 border-b border-[#E2DDD2] pb-5 dark:border-[#2B3532] sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <h1
            class="text-3xl font-semibold tracking-tight text-[#19221F] dark:text-[#F1EFEA] sm:text-4xl"
          >
            Mis Plantas
          </h1>
          <p class="mt-1.5 text-sm text-[#5A635D] tabular-nums dark:text-[#9EA8A3]">
            {{ store.plants().length }}
            {{ store.plants().length === 1 ? 'planta registrada' : 'plantas registradas' }}
            <span aria-hidden="true" class="mx-1.5">·</span>
            @if (store.urgentPlantsCount() > 0) {
              <span class="font-medium text-[#C85A3B] dark:text-[#E88367]">
                {{ store.urgentPlantsCount() }}
                {{ store.urgentPlantsCount() === 1 ? 'requiere atención' : 'requieren atención' }}
              </span>
            } @else {
              <span class="text-[#1F5C4D] dark:text-[#6CD4B2]">Todas al día</span>
            }
          </p>
        </div>

        <a
          routerLink="/nueva"
          class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#C85A3B] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#AD4B2F] whitespace-nowrap shrink-0 dark:bg-[#D46849] dark:hover:bg-[#E07657]"
        >
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">add</mat-icon>
          <span>Añadir Planta</span>
        </a>
      </div>

      <!-- Buscador y filtro por habitación -->
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div class="relative w-full lg:max-w-sm">
          <mat-icon
            class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 !text-[20px] !w-5 !h-5 leading-none text-[#5A635D] dark:text-[#9EA8A3]"
            aria-hidden="true"
          >
            search
          </mat-icon>
          <label for="plant-search" class="sr-only">Buscar planta por nombre</label>
          <input
            id="plant-search"
            type="search"
            [ngModel]="searchQuery()"
            (ngModelChange)="searchQuery.set($event)"
            placeholder="Buscar por nombre o especie..."
            class="min-h-[44px] w-full rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] py-2.5 pl-11 pr-4 text-sm text-[#19221F] placeholder:text-[#7F8782] focus:border-[#1F5C4D] focus:outline-none dark:border-[#2B3532] dark:bg-[#1A211F] dark:text-[#F1EFEA] dark:placeholder:text-[#6F7B75] dark:focus:border-[#6CD4B2]"
          />
        </div>

        <!-- Filtro por habitación / ubicación -->
        <div
          class="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
          role="group"
          aria-label="Filtrar por habitación"
        >
          <button
            type="button"
            (click)="selectedRoom.set('Todas')"
            class="min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            [class.bg-[#1F5C4D]]="selectedRoom() === 'Todas'"
            [class.dark:bg-[#2C7A63]]="selectedRoom() === 'Todas'"
            [class.text-white]="selectedRoom() === 'Todas'"
            [class.bg-[#FCFBF7]]="selectedRoom() !== 'Todas'"
            [class.dark:bg-[#1A211F]]="selectedRoom() !== 'Todas'"
            [class.text-[#5A635D]]="selectedRoom() !== 'Todas'"
            [class.dark:text-[#9EA8A3]]="selectedRoom() !== 'Todas'"
            [class.border]="selectedRoom() !== 'Todas'"
            [class.border-[#E2DDD2]]="selectedRoom() !== 'Todas'"
            [class.dark:border-[#2B3532]]="selectedRoom() !== 'Todas'"
          >
            Todas
          </button>

          @for (room of store.rooms(); track room) {
            <button
              type="button"
              (click)="selectedRoom.set(room)"
              class="min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              [class.bg-[#1F5C4D]]="selectedRoom() === room"
              [class.dark:bg-[#2C7A63]]="selectedRoom() === room"
              [class.text-white]="selectedRoom() === room"
              [class.bg-[#FCFBF7]]="selectedRoom() !== room"
              [class.dark:bg-[#1A211F]]="selectedRoom() !== room"
              [class.text-[#5A635D]]="selectedRoom() !== room"
              [class.dark:text-[#9EA8A3]]="selectedRoom() !== room"
              [class.border]="selectedRoom() !== room"
              [class.border-[#E2DDD2]]="selectedRoom() !== room"
              [class.dark:border-[#2B3532]]="selectedRoom() !== room"
            >
              {{ room }}
            </button>
          }
        </div>
      </div>

      <!-- Estado de error -->
      @if (store.error()) {
        <div
          class="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#C85A3B]/45 bg-[#FCFBF7] p-5 dark:border-[#E88367]/45 dark:bg-[#1A211F] sm:flex-row sm:items-center"
          role="alert"
        >
          <p class="text-sm text-[#A64227] dark:text-[#F29D85]">{{ store.error() }}</p>
          <button
            type="button"
            (click)="store.loadPlants(true)"
            class="min-h-[40px] rounded-xl border border-[#C85A3B] px-4 py-2 text-xs font-medium text-[#A64227] hover:bg-[#FFF5F2] dark:border-[#E88367] dark:text-[#F29D85] dark:hover:bg-[#2C1A16]"
          >
            Reintentar
          </button>
        </div>
      }

      <!-- Estado de carga (Skeleton) -->
      @if (store.loading() && !store.loaded()) {
        <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          @for (item of [1, 2, 3]; track item) {
            <div
              class="overflow-hidden rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] dark:border-[#2B3532] dark:bg-[#1A211F]"
            >
              <div class="aspect-[4/3] animate-pulse bg-[#EAE5D9] dark:bg-[#242D2A]"></div>
              <div class="space-y-3 p-5">
                <div class="h-6 w-2/3 animate-pulse rounded bg-[#EAE5D9] dark:bg-[#242D2A]"></div>
                <div class="h-4 w-1/2 animate-pulse rounded bg-[#EAE5D9] dark:bg-[#242D2A]"></div>
                <div class="h-4 w-full animate-pulse rounded bg-[#EAE5D9] dark:bg-[#242D2A]"></div>
              </div>
            </div>
          }
        </div>
      } @else if (filteredCards().length === 0) {
        <!-- Estado vacío -->
        <div
          class="flex flex-col items-center justify-center rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] px-6 py-14 text-center dark:border-[#2B3532] dark:bg-[#1A211F]"
        >
          <mat-icon
            class="mb-3 !text-[40px] !w-10 !h-10 leading-none text-[#C85A3B] dark:text-[#E88367]"
            aria-hidden="true"
          >
            local_florist
          </mat-icon>
          <h2 class="text-xl font-semibold text-[#19221F] dark:text-[#F1EFEA]">
            @if (store.plants().length === 0) {
              Tu jardín interior está vacío
            } @else {
              No hay plantas con ese filtro
            }
          </h2>
          <p class="mt-1.5 max-w-md text-sm text-[#5A635D] dark:text-[#9EA8A3]">
            @if (store.plants().length === 0) {
              Registra tu primera planta para controlar sus riegos, mezcla de sustrato e historial clínico.
            } @else {
              Prueba con otro término de búsqueda o selecciona todas las habitaciones.
            }
          </p>

          <div class="mt-5 flex flex-wrap justify-center gap-3">
            @if (searchQuery() || selectedRoom() !== 'Todas') {
              <button
                type="button"
                (click)="clearFilters()"
                class="min-h-[44px] rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-4 py-2 text-sm font-medium text-[#1F5C4D] hover:bg-[#EDE8DC] dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#6CD4B2] dark:hover:bg-[#2B3532]"
              >
                Limpiar filtros
              </button>
            }
            <a
              routerLink="/nueva"
              class="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#C85A3B] px-5 py-2 text-sm font-medium text-white hover:bg-[#AD4B2F] dark:bg-[#D46849] dark:hover:bg-[#E07657]"
            >
              Añadir primera planta
            </a>
          </div>
        </div>
      } @else {
        <!-- Cuadrícula de plantas -->
        <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          @for (item of filteredCards(); track item.plant.id) {
            <a
              [routerLink]="['/plantas', item.plant.id]"
              class="group flex flex-col overflow-hidden rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] transition-colors duration-200 hover:border-[#C85A3B]/65 dark:border-[#2B3532] dark:bg-[#1A211F] dark:hover:border-[#6CD4B2]/55"
            >
              <!-- Foto o avatar botánico -->
              <div class="relative aspect-[4/3] w-full overflow-hidden bg-[#ECE7DC] dark:bg-[#1E2724]">
                @if (item.plant.imageUrl && !failedImages()[item.plant.id]) {
                  <img
                    [src]="item.plant.imageUrl"
                    [alt]="item.plant.commonName + ' en ' + item.plant.location"
                    referrerPolicy="no-referrer"
                    (error)="markImageFailed(item.plant.id)"
                    class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                } @else {
                  <app-botanical-avatar
                    [avatarKey]="item.plant.avatarKey"
                    [alt]="item.plant.commonName"
                  />
                }
              </div>

              <!-- Contenido de la tarjeta -->
              <div class="flex flex-1 flex-col justify-between p-5">
                <div>
                  <h2
                    class="text-xl font-semibold leading-snug text-[#19221F] group-hover:text-[#1F5C4D] dark:text-[#F1EFEA] dark:group-hover:text-[#6CD4B2]"
                  >
                    {{ item.plant.commonName }}
                  </h2>
                  @if (item.plant.botanicalName) {
                    <p class="mt-0.5 text-xs italic text-[#5A635D] dark:text-[#9EA8A3]">
                      {{ item.plant.botanicalName }}
                    </p>
                  }

                  <p class="mt-3 text-sm font-medium text-[#2A3631] dark:text-[#D9DEDB]">
                    {{ item.plant.location }}
                  </p>

                  <!-- Metadatos limpios sin píldoras -->
                  <div
                    class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5A635D] tabular-nums dark:text-[#9EA8A3]"
                  >
                    <span>{{ item.plant.lightLevel }}</span>
                    <span aria-hidden="true">·</span>
                    <span>{{ item.plant.humidityPercent }}% humedad</span>
                  </div>
                </div>

                <!-- Estado próximo (con icono + texto, nunca solo color) -->
                <div
                  class="mt-4 flex items-center justify-between border-t border-[#ECE7DC] pt-3.5 dark:border-[#2B3532]"
                >
                  <div
                    class="flex items-center gap-1.5 text-xs font-semibold tabular-nums"
                    [class.text-[#C85A3B]]="
                      item.status.urgency === 'overdue' ||
                      item.status.urgency === 'today'
                    "
                    [class.dark:text-[#E88367]]="
                      item.status.urgency === 'overdue' ||
                      item.status.urgency === 'today'
                    "
                    [class.text-[#B8731E]]="item.status.urgency === 'soon'"
                    [class.dark:text-[#E5A44D]]="item.status.urgency === 'soon'"
                    [class.text-[#1F5C4D]]="item.status.urgency === 'healthy'"
                    [class.dark:text-[#6CD4B2]]="item.status.urgency === 'healthy'"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">
                      {{
                        item.status.primaryType === 'fertilizing'
                          ? 'spa'
                          : item.status.urgency === 'overdue'
                            ? 'warning_amber'
                            : 'water_drop'
                      }}
                    </mat-icon>
                    <span>{{ item.status.label }}</span>
                  </div>

                  <span
                    class="text-xs font-medium text-[#5A635D] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#C85A3B] dark:text-[#9EA8A3] dark:group-hover:text-[#E88367]"
                  >
                    Ver ficha →
                  </span>
                </div>
              </div>
            </a>
          }
        </div>
      }
    </section>
  `,
})
export class PlantsListComponent {
  readonly store = inject(PlantStoreService);

  readonly searchQuery = signal<string>('');
  readonly selectedRoom = signal<string>('Todas');
  readonly failedImages = signal<Record<string, boolean>>({});

  readonly filteredCards = computed<PlantCardItem[]>(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const room = this.selectedRoom();
    const today = getTodayIsoDate();

    return this.store
      .plants()
      .filter((plant) => {
        const matchesRoom = room === 'Todas' || plant.roomCategory === room;
        const matchesQuery =
          !query ||
          plant.commonName.toLowerCase().includes(query) ||
          (plant.botanicalName?.toLowerCase().includes(query) ?? false) ||
          plant.location.toLowerCase().includes(query);
        return matchesRoom && matchesQuery;
      })
      .map((plant) => ({
        plant,
        status: computePlantStatus(plant, today),
      }))
      .sort((a, b) => a.status.daysUntilWatering - b.status.daysUntilWatering);
  });

  clearFilters(): void {
    this.searchQuery.set('');
    this.selectedRoom.set('Todas');
  }

  markImageFailed(plantId: string): void {
    this.failedImages.update((prev) => ({...prev, [plantId]: true}));
  }
}
