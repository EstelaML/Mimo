import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {
  COMMON_SUBSTRATE_INGREDIENTS,
  SUBSTRATE_PALETTE,
  SubstrateIngredient,
} from '../../../domain/models/plant.model';

@Component({
  selector: 'app-substrate-builder',
  standalone: true,
  imports: [FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-4">
      <!-- Barra de progreso apilada -->
      <div>
        <div class="mb-2 flex items-center justify-between text-xs text-[#5A635D] dark:text-[#9EA8A3]">
          <span>Proporción de mezcla actual</span>
          <span
            class="font-mono font-medium tabular-nums"
            [class.text-[#1F5C4D]]="totalPercentage() === 100"
            [class.dark:text-[#6CD4B2]]="totalPercentage() === 100"
            [class.text-[#C85A3B]]="totalPercentage() !== 100"
            [class.dark:text-[#E88367]]="totalPercentage() !== 100"
          >
            {{ totalPercentage() }}% / 100%
          </span>
        </div>

        <div
          class="flex h-4 w-full overflow-hidden rounded-full bg-[#ECE7DC] p-0.5 dark:bg-[#242D2A]"
          role="img"
          aria-label="Gráfico apilado de composición del sustrato"
        >
          @for (item of activeList(); track item.id) {
            @if (item.percentage > 0) {
              <div
                class="h-full transition-all duration-200 first:rounded-l-full last:rounded-r-full"
                [style.width.%]="scaledWidth(item.percentage)"
                [style.backgroundColor]="item.color"
                [title]="item.name + ': ' + item.percentage + '%'"
              ></div>
            }
          }
        </div>
      </div>

      @if (!editing()) {
        <!-- Vista de solo lectura: lista limpia con porcentajes -->
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          @for (item of activeList(); track item.id) {
            <div
              class="flex items-center justify-between border-b border-[#ECE7DC] py-2 text-sm dark:border-[#2B3532]"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <span
                  class="h-3 w-3 shrink-0 rounded-sm"
                  [style.backgroundColor]="item.color"
                  aria-hidden="true"
                ></span>
                <span class="truncate font-medium text-[#19221F] dark:text-[#F1EFEA]">{{
                  item.name
                }}</span>
              </div>
              <span
                class="shrink-0 pl-2 font-mono text-sm font-medium text-[#19221F] tabular-nums dark:text-[#F1EFEA]"
              >
                {{ item.percentage }}%
              </span>
            </div>
          }
        </div>

        @if (allowToggleEdit()) {
          <div class="pt-1">
            <button
              type="button"
              (click)="startEdit()"
              class="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-4 py-2 text-sm font-medium text-[#1F5C4D] transition-colors hover:bg-[#F1ECE1] whitespace-nowrap shrink-0 dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#6CD4B2] dark:hover:bg-[#2B3532]"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">tune</mat-icon>
              <span>Editar mezcla de sustrato</span>
            </button>
          </div>
        }
      } @else {
        <!-- Editor interactivo de porcentajes -->
        <div class="space-y-3 pt-1">
          @for (item of draft(); track item.id; let idx = $index) {
            <div
              class="flex flex-col gap-2 rounded-xl border border-[#E2DDD2] bg-[#F6F3EC] p-3 dark:border-[#2B3532] dark:bg-[#141A19] sm:flex-row sm:items-center"
            >
              <div class="flex items-center gap-2 flex-1 min-w-0">
                <span
                  class="h-4 w-4 shrink-0 rounded"
                  [style.backgroundColor]="item.color"
                  aria-hidden="true"
                ></span>
                <label [for]="'sub-name-' + item.id" class="sr-only">
                  Ingrediente
                </label>
                <input
                  [id]="'sub-name-' + item.id"
                  type="text"
                  [ngModel]="item.name"
                  (ngModelChange)="updateName(idx, $event)"
                  placeholder="Ej. Fibra de coco"
                  class="w-full min-w-0 rounded-lg border border-[#DDD7C9] bg-[#FCFBF7] px-3 py-2 text-sm text-[#19221F] focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                />
              </div>

              <div class="flex items-center justify-between gap-3 sm:justify-end">
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    (click)="stepPercentage(idx, -5)"
                    class="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDD7C9] bg-[#FCFBF7] text-sm font-semibold text-[#19221F] hover:bg-[#EDE8DC] dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:hover:bg-[#2B3532]"
                    aria-label="Restar 5 por ciento"
                  >
                    -
                  </button>
                  <label [for]="'sub-pct-' + item.id" class="sr-only">
                    Porcentaje
                  </label>
                  <div class="relative w-20">
                    <input
                      [id]="'sub-pct-' + item.id"
                      type="number"
                      min="1"
                      max="100"
                      [ngModel]="item.percentage"
                      (ngModelChange)="updatePercentage(idx, $event)"
                      class="w-full rounded-lg border border-[#DDD7C9] bg-[#FCFBF7] py-1.5 pl-2.5 pr-6 text-right font-mono text-sm text-[#19221F] tabular-nums focus:border-[#1F5C4D] focus:outline-none dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:focus:border-[#6CD4B2]"
                    />
                    <span
                      class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[#5A635D] dark:text-[#9EA8A3]"
                      >%</span
                    >
                  </div>
                  <button
                    type="button"
                    (click)="stepPercentage(idx, 5)"
                    class="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDD7C9] bg-[#FCFBF7] text-sm font-semibold text-[#19221F] hover:bg-[#EDE8DC] dark:border-[#34403C] dark:bg-[#222B28] dark:text-[#F1EFEA] dark:hover:bg-[#2B3532]"
                    aria-label="Sumar 5 por ciento"
                  >
                    +
                  </button>
                </div>

                @if (draft().length > 1) {
                  <button
                    type="button"
                    (click)="removeIngredient(idx)"
                    class="flex h-9 w-9 items-center justify-center rounded-lg text-[#5A635D] transition-colors hover:bg-[#C85A3B]/12 hover:text-[#C85A3B] dark:text-[#9EA8A3] dark:hover:text-[#E88367]"
                    aria-label="Quitar ingrediente"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none" aria-hidden="true">delete_outline</mat-icon>
                  </button>
                }
              </div>
            </div>
          }

          <!-- Añadir rápido desde ingredientes habituales -->
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              (click)="addIngredient('')"
              class="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-[#B9B2A2] bg-[#FCFBF7] px-3 py-1.5 text-xs font-medium text-[#1F5C4D] hover:bg-[#EDE8DC] whitespace-nowrap shrink-0 dark:border-[#3A4742] dark:bg-[#1A211F] dark:text-[#6CD4B2] dark:hover:bg-[#222B28]"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-none" aria-hidden="true">add</mat-icon>
              <span>Añadir componente</span>
            </button>

            @for (preset of availablePresets(); track preset) {
              <button
                type="button"
                (click)="addIngredient(preset)"
                class="min-h-[36px] rounded-lg border border-[#E2DDD2] bg-[#FCFBF7] px-2.5 py-1 text-xs text-[#5A635D] transition-colors hover:border-[#1F5C4D] hover:text-[#1F5C4D] whitespace-nowrap shrink-0 dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#9EA8A3] dark:hover:border-[#6CD4B2] dark:hover:text-[#6CD4B2]"
              >
                + {{ preset }}
              </button>
            }
          </div>

          <!-- Validación estricta del 100% -->
          <div
            class="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
            [class.border-[#1F5C4D]/30]="isValidTotal()"
            [class.bg-[#1F5C4D]/8]="isValidTotal()"
            [class.dark:border-[#6CD4B2]/30]="isValidTotal()"
            [class.dark:bg-[#6CD4B2]/10]="isValidTotal()"
            [class.border-[#C85A3B]/45]="!isValidTotal()"
            [class.bg-[#C85A3B]/10]="!isValidTotal()"
            [class.dark:border-[#E88367]/45]="!isValidTotal()"
            [class.dark:bg-[#E88367]/12]="!isValidTotal()"
          >
            <div class="flex items-center gap-2 text-sm">
              @if (isValidTotal()) {
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none text-[#1F5C4D] dark:text-[#6CD4B2]" aria-hidden="true">check_circle</mat-icon>
                <span class="font-medium text-[#1F5C4D] dark:text-[#6CD4B2]">
                  Mezcla equilibrada al 100% exacta.
                </span>
              } @else {
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-none text-[#C85A3B] dark:text-[#E88367]" aria-hidden="true">error_outline</mat-icon>
                <span class="font-medium text-[#A64227] dark:text-[#F29D85]">
                  @if (totalPercentage() < 100) {
                    Falta {{ 100 - totalPercentage() }}% para completar el 100%.
                  } @else {
                    Sobra {{ totalPercentage() - 100 }}% (la suma debe ser 100%).
                  }
                </span>
              }
            </div>

            @if (!isValidTotal() && draft().length > 0) {
              <button
                type="button"
                (click)="autoBalance()"
                class="min-h-[36px] self-start rounded-lg border border-[#C85A3B]/45 bg-[#FCFBF7] px-3 py-1.5 text-xs font-medium text-[#A64227] hover:bg-[#FFF5F2] whitespace-nowrap shrink-0 dark:border-[#E88367]/45 dark:bg-[#222B28] dark:text-[#F29D85] dark:hover:bg-[#2C1A16] sm:self-auto"
              >
                Ajustar al 100%
              </button>
            }
          </div>

          @if (allowToggleEdit()) {
            <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                (click)="cancelEdit()"
                class="min-h-[42px] rounded-xl border border-[#DDD7C9] bg-[#FCFBF7] px-4 py-2 text-sm font-medium text-[#5A635D] hover:bg-[#EDE8DC] whitespace-nowrap shrink-0 dark:border-[#2B3532] dark:bg-[#222B28] dark:text-[#9EA8A3] dark:hover:bg-[#2B3532]"
              >
                Cancelar
              </button>
              <button
                type="button"
                [disabled]="!isValidTotal() || saving()"
                (click)="saveEdit()"
                class="min-h-[42px] rounded-xl bg-[#1F5C4D] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#18483C] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 dark:bg-[#2C7A63] dark:hover:bg-[#348F74]"
              >
                {{ saving() ? 'Guardando...' : 'Guardar mezcla' }}
              </button>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class SubstrateBuilderComponent {
  readonly ingredients = input.required<SubstrateIngredient[]>();
  readonly alwaysEdit = input<boolean>(false);
  readonly allowToggleEdit = input<boolean>(true);
  readonly saving = input<boolean>(false);

  readonly saveMix = output<SubstrateIngredient[]>();
  readonly mixChange = output<{
    ingredients: SubstrateIngredient[];
    valid: boolean;
  }>();

  readonly editing = signal<boolean>(false);
  readonly draft = signal<SubstrateIngredient[]>([]);

  readonly activeList = computed(() =>
    this.editing() ? this.draft() : this.ingredients(),
  );

  readonly totalPercentage = computed(() =>
    this.activeList().reduce(
      (sum, item) => sum + (Number.isFinite(item.percentage) ? item.percentage : 0),
      0,
    ),
  );

  readonly isValidTotal = computed(
    () =>
      this.totalPercentage() === 100 &&
      this.activeList().length > 0 &&
      this.activeList().every((i) => i.name.trim().length > 0 && i.percentage >= 1),
  );

  readonly availablePresets = computed(() => {
    const existing = new Set(
      this.draft().map((d) => d.name.trim().toLowerCase()),
    );
    return COMMON_SUBSTRATE_INGREDIENTS.filter(
      (name) => !existing.has(name.toLowerCase()),
    ).slice(0, 4);
  });

  constructor() {
    effect(() => {
      const source = this.ingredients();
      if (this.alwaysEdit()) {
        this.editing.set(true);
        if (this.draft().length === 0) {
          this.draft.set(source.map((item) => ({...item})));
        }
      }
    });
  }

  scaledWidth(pct: number): number {
    const total = Math.max(100, this.totalPercentage());
    return Math.max(0, (pct / total) * 100);
  }

  startEdit(): void {
    this.draft.set(this.ingredients().map((item) => ({...item})));
    this.editing.set(true);
  }

  cancelEdit(): void {
    this.editing.set(false);
    this.draft.set([]);
  }

  updateName(index: number, value: string): void {
    this.draft.update((list) =>
      list.map((item, i) => (i === index ? {...item, name: value} : item)),
    );
    this.emitDraftChange();
  }

  updatePercentage(index: number, raw: number | string): void {
    const num = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)));
    this.draft.update((list) =>
      list.map((item, i) => (i === index ? {...item, percentage: num} : item)),
    );
    this.emitDraftChange();
  }

  stepPercentage(index: number, delta: number): void {
    this.draft.update((list) =>
      list.map((item, i) => {
        if (i !== index) return item;
        const next = Math.max(1, Math.min(100, item.percentage + delta));
        return {...item, percentage: next};
      }),
    );
    this.emitDraftChange();
  }

  addIngredient(name: string): void {
    const currentSum = this.draft().reduce((s, item) => s + item.percentage, 0);
    const suggested = Math.max(5, 100 - currentSum);
    const colorIndex = this.draft().length % SUBSTRATE_PALETTE.length;
    const newItem: SubstrateIngredient = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name || 'Nuevo componente',
      percentage: suggested,
      color: SUBSTRATE_PALETTE[colorIndex],
    };
    this.draft.update((list) => [...list, newItem]);
    this.emitDraftChange();
  }

  removeIngredient(index: number): void {
    this.draft.update((list) => list.filter((_, i) => i !== index));
    this.emitDraftChange();
  }

  autoBalance(): void {
    const list = this.draft();
    if (list.length === 0) return;
    const total = list.reduce((s, item) => s + Math.max(1, item.percentage), 0);
    if (total === 0) return;

    const scaled = list.map((item) => ({
      ...item,
      percentage: Math.max(1, Math.round((item.percentage / total) * 100)),
    }));

    const newSum = scaled.reduce((s, item) => s + item.percentage, 0);
    const diff = 100 - newSum;
    if (diff !== 0) {
      let maxIdx = 0;
      for (let i = 1; i < scaled.length; i++) {
        if (scaled[i].percentage > scaled[maxIdx].percentage) {
          maxIdx = i;
        }
      }
      scaled[maxIdx].percentage = Math.max(1, scaled[maxIdx].percentage + diff);
    }

    this.draft.set(scaled);
    this.emitDraftChange();
  }

  saveEdit(): void {
    if (!this.isValidTotal()) return;
    const clean = this.draft().map((item) => ({
      ...item,
      name: item.name.trim(),
    }));
    this.saveMix.emit(clean);
    this.editing.set(false);
  }

  private emitDraftChange(): void {
    const clean = this.draft();
    this.mixChange.emit({
      ingredients: clean,
      valid: this.isValidTotal(),
    });
  }
}
