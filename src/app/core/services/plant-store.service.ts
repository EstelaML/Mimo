import {isPlatformBrowser} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {
  computed,
  effect,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {AuthService} from './auth.service';
import {
  buildNextCareEvents,
  computePlantStatus,
  CreateCareLogPayload,
  CreatePlantPayload,
  getTodayIsoDate,
  Plant,
  UpdatePlantPayload,
} from '../../domain/models/plant.model';

@Injectable({providedIn: 'root'})
export class PlantStoreService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly auth = inject(AuthService);

  private readonly _plants = signal<Plant[]>([]);
  private readonly _loading = signal<boolean>(false);
  private readonly _loaded = signal<boolean>(false);
  private readonly _error = signal<string | null>(null);
  private readonly _toast = signal<{message: string; tone: 'success' | 'error'} | null>(null);

  readonly plants = this._plants.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly loaded = this._loaded.asReadonly();
  readonly error = this._error.asReadonly();
  readonly toast = this._toast.asReadonly();

  readonly rooms = computed(() => {
    const unique = new Set<string>();
    for (const plant of this._plants()) {
      if (plant.roomCategory) unique.add(plant.roomCategory);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  });

  readonly pendingTasksCount = computed(() => {
    const today = getTodayIsoDate();
    return buildNextCareEvents(this._plants(), today).filter(
      (ev) => ev.daysFromToday <= 0,
    ).length;
  });

  readonly urgentPlantsCount = computed(() => {
    const today = getTodayIsoDate();
    return this._plants().filter((plant) => {
      const status = computePlantStatus(plant, today);
      return status.urgency === 'overdue' || status.urgency === 'today';
    }).length;
  });

  constructor() {
    effect(() => {
      const userId = this.auth.user()?.id ?? null;
      if (!isPlatformBrowser(this.platformId)) return;

      if (userId) {
        void this.loadPlants(true);
      } else {
        this.clearState();
      }
    });
  }

  clearState(): void {
    this._plants.set([]);
    this._loaded.set(false);
    this._loading.set(false);
    this._error.set(null);
  }

  getPlantById(id: string): Plant | undefined {
    return this._plants().find((p) => p.id === id);
  }

  showToast(message: string, tone: 'success' | 'error' = 'success'): void {
    this._toast.set({message, tone});
    if (isPlatformBrowser(this.platformId)) {
      window.setTimeout(() => {
        if (this._toast()?.message === message) {
          this._toast.set(null);
        }
      }, 3200);
    }
  }

  dismissToast(): void {
    this._toast.set(null);
  }

  async loadPlants(force = false): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    if (!this.auth.isAuthenticated()) {
      this.clearState();
      return;
    }
    if (this._loading() || (this._loaded() && !force)) return;

    this._loading.set(true);
    this._error.set(null);
    try {
      const plants = await firstValueFrom(this.http.get<Plant[]>('/api/plants'));
      this._plants.set(plants);
      this._loaded.set(true);
    } catch (err) {
      console.error('Error al cargar plantas:', err);
      this._error.set('No se pudieron cargar tus plantas. Intenta recargar.');
    } finally {
      this._loading.set(false);
    }
  }

  async fetchPlant(id: string): Promise<Plant | null> {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const plant = await firstValueFrom(
        this.http.get<Plant>(`/api/plants/${encodeURIComponent(id)}`),
      );
      this.upsertPlantInState(plant);
      return plant;
    } catch (err) {
      console.error('Error al cargar ficha:', err);
      return null;
    }
  }

  async createPlant(payload: CreatePlantPayload): Promise<Plant | null> {
    try {
      const created = await firstValueFrom(
        this.http.post<Plant>('/api/plants', payload),
      );
      this._plants.update((curr) => [created, ...curr]);
      this.showToast(`${created.commonName} añadida a tu colección.`);
      return created;
    } catch (err) {
      console.error('Error al crear planta:', err);
      this.showToast('No se pudo guardar la nueva planta.', 'error');
      return null;
    }
  }

  async updatePlant(
    id: string,
    payload: UpdatePlantPayload,
    successMessage = 'Cambios guardados.',
  ): Promise<Plant | null> {
    try {
      const updated = await firstValueFrom(
        this.http.patch<Plant>(`/api/plants/${encodeURIComponent(id)}`, payload),
      );
      this.upsertPlantInState(updated);
      this.showToast(successMessage);
      return updated;
    } catch (err) {
      console.error('Error al actualizar planta:', err);
      this.showToast('No se pudieron guardar los cambios.', 'error');
      return null;
    }
  }

  async deletePlant(id: string): Promise<boolean> {
    try {
      await firstValueFrom(
        this.http.delete<void>(`/api/plants/${encodeURIComponent(id)}`),
      );
      this._plants.update((curr) => curr.filter((p) => p.id !== id));
      this.showToast('Planta eliminada de tu colección.');
      return true;
    } catch (err) {
      console.error('Error al eliminar planta:', err);
      this.showToast('No se pudo eliminar la planta.', 'error');
      return false;
    }
  }

  async addCareLog(
    plantId: string,
    payload: CreateCareLogPayload,
  ): Promise<Plant | null> {
    try {
      const updated = await firstValueFrom(
        this.http.post<Plant>(
          `/api/plants/${encodeURIComponent(plantId)}/care-logs`,
          payload,
        ),
      );
      this.upsertPlantInState(updated);

      const labelMap: Record<CreateCareLogPayload['type'], string> = {
        watering: 'Riego registrado en la bitácora.',
        fertilizing: 'Fertilización registrada en la bitácora.',
        medication: 'Tratamiento registrado en la bitácora.',
      };
      this.showToast(labelMap[payload.type]);
      return updated;
    } catch (err) {
      console.error('Error al registrar cuidado:', err);
      this.showToast('No se pudo registrar el cuidado.', 'error');
      return null;
    }
  }

  async deleteCareLog(plantId: string, logId: string): Promise<Plant | null> {
    try {
      const updated = await firstValueFrom(
        this.http.delete<Plant>(
          `/api/plants/${encodeURIComponent(plantId)}/care-logs/${encodeURIComponent(logId)}`,
        ),
      );
      this.upsertPlantInState(updated);
      this.showToast('Registro eliminado de la bitácora.');
      return updated;
    } catch (err) {
      console.error('Error al eliminar registro:', err);
      this.showToast('No se pudo eliminar el registro.', 'error');
      return null;
    }
  }

  async completeCalendarEvent(
    plantId: string,
    type: 'watering' | 'fertilizing',
    plantName: string,
  ): Promise<Plant | null> {
    try {
      const updated = await firstValueFrom(
        this.http.post<Plant>('/api/calendar/complete', {
          plantId,
          type,
          performedAt: getTodayIsoDate(),
        }),
      );
      this.upsertPlantInState(updated);
      const actionLabel = type === 'watering' ? 'Riego' : 'Fertilización';
      this.showToast(`${actionLabel} completado para ${plantName}. Próxima fecha recalculada.`);
      return updated;
    } catch (err) {
      console.error('Error al completar evento:', err);
      this.showToast('No se pudo completar la tarea.', 'error');
      return null;
    }
  }

  async compressImageFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Error leyendo archivo'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Archivo de imagen inválido'));
        img.onload = () => {
          const maxDim = 900;
          let {width, height} = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas no disponible'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  private upsertPlantInState(plant: Plant): void {
    this._plants.update((curr) => {
      const idx = curr.findIndex((p) => p.id === plant.id);
      if (idx === -1) return [plant, ...curr];
      const next = [...curr];
      next[idx] = plant;
      return next;
    });
  }
}
