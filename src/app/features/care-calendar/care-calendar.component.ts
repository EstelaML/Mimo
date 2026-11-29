import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';
import {PlantStoreService} from '../../core/services/plant-store.service';
import {
  addDaysToIsoDate,
  buildNextCareEvents,
  buildScheduledEventsInRange,
  formatShortSpanishDate,
  getTodayIsoDate,
  ScheduledCareEvent,
} from '../../domain/models/plant.model';

interface CalendarDayCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  events: ScheduledCareEvent[];
}

const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

@Component({
  selector: 'app-care-calendar',
  standalone: true,
  imports: [RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6 pb-8">
      <!-- Encabezado -->
      <div
        class="flex flex-col gap-3 border-b border-[#E2DDD2] pb-5 dark:border-[#1D2522] sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <h1
            class="text-3xl font-semibold tracking-tight text-[#19221F] dark:text-[#F1EFEA] sm:text-4xl"
          >
            Calendario de Cuidados
          </h1>
          <p class="mt-1.5 text-sm text-[#5A635D] tabular-nums dark:text-[#9EA8A3]">
            Previsión automática de riegos y fertilizaciones según tu última actividad
          </p>
        </div>

        <!-- Leyenda visual -->
        <div class="flex items-center gap-5 text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]">
          <div class="flex items-center gap-1.5">
            <mat-icon
              class="!text-[16px] !w-4 !h-4 leading-none text-[#2A6F82] dark:text-[#63B3ED]"
              aria-hidden="true"
            >
              water_drop
            </mat-icon>
            <span>Riego</span>
          </div>
          <div class="flex items-center gap-1.5">
            <mat-icon
              class="!text-[16px] !w-4 !h-4 leading-none text-[#C67D2E] dark:text-[#E5A44D]"
              aria-hidden="true"
            >
              spa
            </mat-icon>
            <span>Fertilización</span>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
        <!-- Calendario Mensual -->
        <div class="space-y-4">
          <div
            class="rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-4 dark:border-[#1D2522] dark:bg-[#0E1211] sm:p-6"
          >
            <!-- Navegación del mes -->
            <div class="mb-5 flex items-center justify-between gap-2">
              <h2 class="text-xl font-semibold capitalize text-[#19221F] dark:text-[#F1EFEA]">
                {{ currentMonthTitle() }}
              </h2>

              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  (click)="shiftMonth(-1)"
                  class="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2DDD2] text-[#19221F] hover:bg-[#EDE8DC] dark:border-[#1D2522] dark:text-[#F1EFEA] dark:hover:bg-[#141A18]"
                  aria-label="Mes anterior"
                >
                  <mat-icon class="!text-[20px] !w-5 !h-5 leading-none" aria-hidden="true">chevron_left</mat-icon>
                </button>
                <button
                  type="button"
                  (click)="goToToday()"
                  class="min-h-[40px] rounded-xl border border-[#E2DDD2] px-3.5 py-2 text-xs font-medium text-[#1F5C4D] hover:bg-[#EDE8DC] dark:border-[#1D2522] dark:text-[#6CD4B2] dark:hover:bg-[#141A18]"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  (click)="shiftMonth(1)"
                  class="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2DDD2] text-[#19221F] hover:bg-[#EDE8DC] dark:border-[#1D2522] dark:text-[#F1EFEA] dark:hover:bg-[#141A18]"
                  aria-label="Mes siguiente"
                >
                  <mat-icon class="!text-[20px] !w-5 !h-5 leading-none" aria-hidden="true">chevron_right</mat-icon>
                </button>
              </div>
            </div>

            <!-- Cabecera días de la semana -->
            <div class="grid grid-cols-7 gap-1 pb-2 text-center text-xs font-medium text-[#5A635D] dark:text-[#9EA8A3]">
              @for (wd of weekdays; track wd) {
                <div class="py-1">{{ wd }}</div>
              }
            </div>

            <!-- Celdas del mes -->
            <div class="grid grid-cols-7 gap-1 sm:gap-1.5">
              @for (cell of monthCells(); track cell.isoDate) {
                <button
                  type="button"
                  (click)="selectedDate.set(cell.isoDate)"
                  class="flex min-h-[68px] flex-col items-stretch justify-between rounded-xl border p-1.5 text-left transition-colors sm:min-h-[86px] sm:p-2"
                  [class.border-[#C85A3B]]="selectedDate() === cell.isoDate"
                  [class.dark:border-[#E88367]]="selectedDate() === cell.isoDate"
                  [class.bg-[#F8EFEA]]="selectedDate() === cell.isoDate"
                  [class.dark:bg-[#1A1311]]="selectedDate() === cell.isoDate"
                  [class.border-[#ECE7DC]]="selectedDate() !== cell.isoDate && cell.inCurrentMonth"
                  [class.dark:border-[#1D2522]]="selectedDate() !== cell.isoDate && cell.inCurrentMonth"
                  [class.bg-[#FCFBF7]]="selectedDate() !== cell.isoDate && cell.inCurrentMonth"
                  [class.dark:bg-[#0E1211]]="selectedDate() !== cell.isoDate && cell.inCurrentMonth"
                  [class.border-transparent]="selectedDate() !== cell.isoDate && !cell.inCurrentMonth"
                  [class.bg-[#F2EFE8]]="selectedDate() !== cell.isoDate && !cell.inCurrentMonth"
                  [class.dark:bg-[#0A0D0C]]="selectedDate() !== cell.isoDate && !cell.inCurrentMonth"
                  [class.opacity-50]="!cell.inCurrentMonth"
                >
                  <div class="flex items-center justify-between">
                    <span
                      class="inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs tabular-nums"
                      [class.bg-[#1F5C4D]]="cell.isToday"
                      [class.dark:bg-[#6CD4B2]]="cell.isToday"
                      [class.text-white]="cell.isToday"
                      [class.dark:text-[#0F1B17]]="cell.isToday"
                      [class.font-semibold]="cell.isToday"
                      [class.text-[#19221F]]="!cell.isToday"
                      [class.dark:text-[#F1EFEA]]="!cell.isToday"
                    >
                      {{ cell.dayNumber }}
                    </span>
                    @if (cell.events.length > 0) {
                      <span class="font-mono text-[10px] text-[#5A635D] tabular-nums dark:text-[#9EA8A3] sm:hidden">
                        {{ cell.events.length }}
                      </span>
                    }
                  </div>

                  <!-- Eventos visibles en celda -->
                  @if (cell.events.length > 0) {
                    <div class="mt-1 space-y-0.5 overflow-hidden">
                      @for (ev of cell.events.slice(0, 2); track ev.id) {
                        <div
                          class="flex items-center gap-1 truncate rounded px-1 py-0.5 text-[10px] font-medium"
                          [class.bg-[#2A6F82]/14]="ev.type === 'watering'"
                          [class.dark:bg-[#63B3ED]/15]="ev.type === 'watering'"
                          [class.text-[#1E5666]]="ev.type === 'watering'"
                          [class.dark:text-[#89C8F5]]="ev.type === 'watering'"
                          [class.bg-[#C67D2E]/16]="ev.type === 'fertilizing'"
                          [class.dark:bg-[#E5A44D]/16]="ev.type === 'fertilizing'"
                          [class.text-[#8F5516]]="ev.type === 'fertilizing'"
                          [class.dark:text-[#F0B86B]]="ev.type === 'fertilizing'"
                        >
                          <mat-icon
                            class="shrink-0 !text-[11px] !w-[11px] !h-[11px] leading-none"
                            aria-hidden="true"
                          >
                            {{ ev.type === 'watering' ? 'water_drop' : 'spa' }}
                          </mat-icon>
                          <span class="hidden truncate sm:inline">
                            {{ ev.plantName }}
                          </span>
                        </div>
                      }
                      @if (cell.events.length > 2) {
                        <span class="block pl-1 font-mono text-[10px] text-[#5A635D] tabular-nums dark:text-[#9EA8A3]">
                          +{{ cell.events.length - 2 }} más
                        </span>
                      }
                    </div>
                  }
                </button>
              }
            </div>
          </div>

          <!-- Detalle del día seleccionado -->
          <div class="rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-5 dark:border-[#1D2522] dark:bg-[#0E1211] sm:p-6">
            <div class="flex items-center justify-between border-b border-[#ECE7DC] pb-3 dark:border-[#1D2522]">
              <h3 class="font-editorial text-lg font-semibold capitalize text-[#19221F] dark:text-[#F1EFEA]">
                {{ formatShortDate(selectedDate()) }}
              </h3>
              <span class="font-mono text-xs text-[#5A635D] tabular-nums dark:text-[#9EA8A3]">
                {{ selectedDayEvents().length }}
                {{ selectedDayEvents().length === 1 ? 'tarea' : 'tareas' }}
              </span>
            </div>

            @if (selectedDayEvents().length === 0) {
              <p class="py-6 text-sm text-[#5A635D] dark:text-[#9EA8A3]">
                No hay riegos ni fertilizaciones programadas para este día.
              </p>
            } @else {
              <div class="divide-y divide-[#ECE7DC] dark:divide-[#1D2522]">
                @for (ev of selectedDayEvents(); track ev.id) {
                  <div
                    class="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <div
                        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                        [class.bg-[#2A6F82]/14]="ev.type === 'watering'"
                        [class.dark:bg-[#63B3ED]/15]="ev.type === 'watering'"
                        [class.text-[#1E5666]]="ev.type === 'watering'"
                        [class.dark:text-[#63B3ED]]="ev.type === 'watering'"
                        [class.bg-[#C67D2E]/16]="ev.type === 'fertilizing'"
                        [class.dark:bg-[#E5A44D]/16]="ev.type === 'fertilizing'"
                        [class.text-[#8F5516]]="ev.type === 'fertilizing'"
                        [class.dark:text-[#E5A44D]]="ev.type === 'fertilizing'"
                      >
                        <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">
                          {{ ev.type === 'watering' ? 'water_drop' : 'spa' }}
                        </mat-icon>
                      </div>

                      <div class="min-w-0">
                        <a
                          [routerLink]="['/plantas', ev.plantId]"
                          class="block truncate text-sm font-semibold text-[#19221F] hover:text-[#1F5C4D] dark:text-[#F1EFEA] dark:hover:text-[#6CD4B2]"
                        >
                          {{ ev.plantName }}
                        </a>
                        <p class="truncate text-xs text-[#5A635D] dark:text-[#9EA8A3]">
                          {{ ev.type === 'watering' ? 'Riego programado' : 'Fertilización programada' }}
                          · {{ ev.location }}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      [disabled]="completingId() === ev.id"
                      (click)="completeEvent(ev)"
                      class="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#1F5C4D] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#18483C] disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-[#2C7A63] dark:hover:bg-[#348F74]"
                    >
                      <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">check</mat-icon>
                      <span>
                        {{ completingId() === ev.id ? 'Registrando...' : 'Completar' }}
                      </span>
                    </button>
                  </div>
                }
              </div>
            }
          </div>
        </div>

        <!-- Lista lateral: Esta semana -->
        <aside class="rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-5 dark:border-[#1D2522] dark:bg-[#0E1211] sm:p-6">
          <div class="flex items-center justify-between border-b border-[#ECE7DC] pb-4 dark:border-[#1D2522]">
            <div>
              <h2 class="text-xl font-semibold text-[#19221F] dark:text-[#F1EFEA]">Esta semana</h2>
              <p class="mt-0.5 text-xs text-[#5A635D] dark:text-[#9EA8A3]">
                Tareas pendientes y próximos 7 días
              </p>
            </div>
            <span class="font-mono text-xs font-semibold text-[#C85A3B] tabular-nums dark:text-[#E88367]">
              {{ thisWeekEvents().length }}
            </span>
          </div>

          @if (thisWeekEvents().length === 0) {
            <div class="py-10 text-center">
              <mat-icon
                class="mb-2 !text-[32px] !w-8 !h-8 leading-none text-[#1F5C4D] dark:text-[#6CD4B2]"
                aria-hidden="true"
              >
                check_circle_outline
              </mat-icon>
              <p class="text-sm font-medium text-[#19221F] dark:text-[#F1EFEA]">
                Todo al día esta semana
              </p>
              <p class="mt-1 text-xs text-[#5A635D] dark:text-[#9EA8A3]">
                No tienes riegos ni fertilizaciones pendientes en los próximos 7 días.
              </p>
            </div>
          } @else {
            <div class="divide-y divide-[#ECE7DC] dark:divide-[#1D2522]">
              @for (ev of thisWeekEvents(); track ev.id) {
                <div class="space-y-3 py-4">
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex items-start gap-2.5 min-w-0">
                      <div
                        class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        [class.bg-[#2A6F82]/14]="ev.type === 'watering'"
                        [class.dark:bg-[#63B3ED]/15]="ev.type === 'watering'"
                        [class.text-[#1E5666]]="ev.type === 'watering'"
                        [class.dark:text-[#63B3ED]]="ev.type === 'watering'"
                        [class.bg-[#C67D2E]/16]="ev.type === 'fertilizing'"
                        [class.dark:bg-[#E5A44D]/16]="ev.type === 'fertilizing'"
                        [class.text-[#8F5516]]="ev.type === 'fertilizing'"
                        [class.dark:text-[#E5A44D]]="ev.type === 'fertilizing'"
                      >
                        <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-none" aria-hidden="true">
                          {{ ev.type === 'watering' ? 'water_drop' : 'spa' }}
                        </mat-icon>
                      </div>

                      <div class="min-w-0">
                        <a
                          [routerLink]="['/plantas', ev.plantId]"
                          class="block truncate text-sm font-semibold text-[#19221F] hover:text-[#1F5C4D] dark:text-[#F1EFEA] dark:hover:text-[#6CD4B2]"
                        >
                          {{ ev.plantName }}
                        </a>
                        <p class="truncate text-xs text-[#5A635D] dark:text-[#9EA8A3]">
                          {{ ev.type === 'watering' ? 'Regar' : 'Fertilizar' }}
                          · {{ ev.location }}
                        </p>
                        <p
                          class="mt-1 text-xs font-semibold tabular-nums"
                          [class.text-[#C85A3B]]="ev.isOverdue || ev.isToday"
                          [class.dark:text-[#E88367]]="ev.isOverdue || ev.isToday"
                          [class.text-[#1F5C4D]]="!ev.isOverdue && !ev.isToday"
                          [class.dark:text-[#6CD4B2]]="!ev.isOverdue && !ev.isToday"
                        >
                          {{ dueLabel(ev) }}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      [disabled]="completingId() === ev.id"
                      (click)="completeEvent(ev)"
                      class="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#1F5C4D]/30 bg-[#EEF5F2] px-3 py-1.5 text-xs font-semibold text-[#1F5C4D] transition-colors hover:bg-[#1F5C4D] hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-[#6CD4B2]/35 dark:bg-[#12201C] dark:text-[#6CD4B2] dark:hover:bg-[#2C7A63] dark:hover:text-white"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-none" aria-hidden="true">check</mat-icon>
                      <span>Completar</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </aside>
      </div>
    </section>
  `,
})
export class CareCalendarComponent {
  readonly store = inject(PlantStoreService);
  readonly weekdays = WEEKDAY_LABELS;

  private readonly now = new Date();
  readonly viewYear = signal<number>(this.now.getFullYear());
  readonly viewMonth = signal<number>(this.now.getMonth()); // 0-indexed
  readonly selectedDate = signal<string>(getTodayIsoDate());
  readonly completingId = signal<string | null>(null);

  readonly currentMonthTitle = computed(() => {
    const d = new Date(Date.UTC(this.viewYear(), this.viewMonth(), 1));
    return new Intl.DateTimeFormat('es-ES', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(d);
  });

  readonly monthCells = computed<CalendarDayCell[]>(() => {
    const year = this.viewYear();
    const month = this.viewMonth();
    const today = getTodayIsoDate();

    const firstDay = new Date(Date.UTC(year, month, 1));
    const jsDow = firstDay.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = (jsDow + 6) % 7;

    const gridStartDate = new Date(Date.UTC(year, month, 1 - mondayOffset));
    const gridEndDate = new Date(Date.UTC(year, month, 1 - mondayOffset + 41));

    const startIso = gridStartDate.toISOString().slice(0, 10);
    const endIso = gridEndDate.toISOString().slice(0, 10);

    const events = buildScheduledEventsInRange(
      this.store.plants(),
      startIso,
      endIso,
      today,
    );

    const eventMap = new Map<string, ScheduledCareEvent[]>();
    for (const ev of events) {
      const list = eventMap.get(ev.scheduledDate) ?? [];
      list.push(ev);
      eventMap.set(ev.scheduledDate, list);
    }

    const cells: CalendarDayCell[] = [];
    for (let i = 0; i < 42; i++) {
      const isoDate = addDaysToIsoDate(startIso, i);
      const cellDate = new Date(`${isoDate}T00:00:00Z`);
      cells.push({
        isoDate,
        dayNumber: cellDate.getUTCDate(),
        inCurrentMonth: cellDate.getUTCMonth() === month,
        isToday: isoDate === today,
        events: eventMap.get(isoDate) ?? [],
      });
    }
    return cells;
  });

  readonly selectedDayEvents = computed(() => {
    const target = this.selectedDate();
    return this.monthCells().find((c) => c.isoDate === target)?.events ?? [];
  });

  readonly thisWeekEvents = computed(() => {
    const today = getTodayIsoDate();
    return buildNextCareEvents(this.store.plants(), today).filter(
      (ev) => ev.daysFromToday <= 7,
    );
  });

  shiftMonth(delta: number): void {
    const next = new Date(Date.UTC(this.viewYear(), this.viewMonth() + delta, 1));
    this.viewYear.set(next.getUTCFullYear());
    this.viewMonth.set(next.getUTCMonth());
  }

  goToToday(): void {
    const now = new Date();
    this.viewYear.set(now.getFullYear());
    this.viewMonth.set(now.getMonth());
    this.selectedDate.set(getTodayIsoDate());
  }

  formatShortDate(iso: string): string {
    return formatShortSpanishDate(iso);
  }

  dueLabel(ev: ScheduledCareEvent): string {
    if (ev.daysFromToday < 0) {
      const days = Math.abs(ev.daysFromToday);
      return days === 1 ? 'Atrasado 1 día' : `Atrasado ${days} días`;
    }
    if (ev.daysFromToday === 0) return 'Hoy';
    if (ev.daysFromToday === 1) return 'Mañana';
    return `En ${ev.daysFromToday} días · ${formatShortSpanishDate(ev.scheduledDate)}`;
  }

  async completeEvent(ev: ScheduledCareEvent): Promise<void> {
    if (this.completingId()) return;
    this.completingId.set(ev.id);
    try {
      await this.store.completeCalendarEvent(ev.plantId, ev.type, ev.plantName);
    } finally {
      this.completingId.set(null);
    }
  }
}
