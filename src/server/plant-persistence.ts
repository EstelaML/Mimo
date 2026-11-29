import {
  CareLog,
  CreateCareLogPayload,
  CreatePlantPayload,
  getTodayIsoDate,
  normalizeIsoDate,
  Plant,
  UpdatePlantPayload,
} from '../app/domain/models/plant.model';
import {getSupabaseAuthConfig} from './supabase-auth';

export interface PlantAuthContext {
  userId: string;
  accessToken: string;
}

/**
 * Almacén de plantas respaldado por Supabase PostgREST con aislamiento estricto
 * por usuario autenticado (JWT de Supabase + Row Level Security + filtros user_id).
 */
export class SupabaseRestPlantStore {
  constructor(
    private readonly baseUrl: string,
    private readonly anonKey: string,
  ) {}

  private headers(
    accessToken: string,
    extra?: Record<string, string>,
  ): Record<string, string> {
    return {
      apikey: this.anonKey,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  private mapRowToPlant(row: Record<string, unknown>): Plant {
    const substrateRows = Array.isArray(row['substrate_components'])
      ? (row['substrate_components'] as Record<string, unknown>[])
      : [];
    const logRows = Array.isArray(row['care_logs'])
      ? (row['care_logs'] as Record<string, unknown>[])
      : [];

    return {
      id: String(row['id']),
      commonName: String(row['common_name']),
      botanicalName: row['botanical_name']
        ? String(row['botanical_name'])
        : undefined,
      location: String(row['location']),
      roomCategory: String(row['room_category'] ?? 'Salón'),
      lightLevel: row['light_level'] as Plant['lightLevel'],
      humidityPercent: Number(row['humidity_percent'] ?? 50),
      imageUrl: row['image_url'] ? String(row['image_url']) : undefined,
      avatarKey: (row['avatar_key'] as Plant['avatarKey']) ?? 'monstera',
      wateringFrequencyDays: Number(row['watering_frequency_days'] ?? 7),
      fertilizingFrequencyDays: Number(row['fertilizing_frequency_days'] ?? 30),
      lastWateredAt: normalizeIsoDate(
        String(row['last_watered_at'] ?? getTodayIsoDate()),
      ),
      lastFertilizedAt: normalizeIsoDate(
        String(row['last_fertilized_at'] ?? getTodayIsoDate()),
      ),
      notes: row['notes'] ? String(row['notes']) : undefined,
      substrate: substrateRows
        .sort(
          (a, b) => Number(a['sort_order'] ?? 0) - Number(b['sort_order'] ?? 0),
        )
        .map((s) => ({
          id: String(s['id']),
          name: String(s['ingredient_name']),
          percentage: Number(s['percentage']),
          color: String(s['color_hex'] ?? '#4A7C59'),
        })),
      careLogs: logRows
        .sort((a, b) =>
          String(b['performed_at'] ?? '').localeCompare(
            String(a['performed_at'] ?? ''),
          ),
        )
        .map((l) => ({
          id: String(l['id']),
          plantId: String(l['plant_id']),
          type: l['care_type'] as CareLog['type'],
          performedAt: normalizeIsoDate(String(l['performed_at'])),
          fertilizerName: l['fertilizer_name']
            ? String(l['fertilizer_name'])
            : undefined,
          pestOrIssue: l['pest_or_issue']
            ? String(l['pest_or_issue'])
            : undefined,
          productName: l['product_name']
            ? String(l['product_name'])
            : undefined,
          dosage: l['dosage'] ? String(l['dosage']) : undefined,
          notes: l['notes'] ? String(l['notes']) : undefined,
          createdAt: String(l['created_at'] ?? new Date().toISOString()),
        })),
      createdAt: String(row['created_at'] ?? new Date().toISOString()),
      updatedAt: String(row['updated_at'] ?? new Date().toISOString()),
    };
  }

  async listPlants(auth: PlantAuthContext): Promise<Plant[]> {
    const encodedUserId = encodeURIComponent(auth.userId);
    const res = await fetch(
      `${this.baseUrl}/rest/v1/plants?user_id=eq.${encodedUserId}&select=*,substrate_components(*),care_logs(*)&order=created_at.desc`,
      {headers: this.headers(auth.accessToken)},
    );
    if (!res.ok) {
      throw new Error(`Supabase listPlants error: ${res.status}`);
    }
    const rows = (await res.json()) as Record<string, unknown>[];
    return rows.map((r) => this.mapRowToPlant(r));
  }

  async getPlant(id: string, auth: PlantAuthContext): Promise<Plant | null> {
    const encodedId = encodeURIComponent(id);
    const encodedUserId = encodeURIComponent(auth.userId);
    const res = await fetch(
      `${this.baseUrl}/rest/v1/plants?id=eq.${encodedId}&user_id=eq.${encodedUserId}&select=*,substrate_components(*),care_logs(*)`,
      {headers: this.headers(auth.accessToken)},
    );
    if (!res.ok) {
      throw new Error(`Supabase getPlant error: ${res.status}`);
    }
    const rows = (await res.json()) as Record<string, unknown>[];
    return rows[0] ? this.mapRowToPlant(rows[0]) : null;
  }

  async createPlant(
    payload: CreatePlantPayload,
    auth: PlantAuthContext,
  ): Promise<Plant> {
    const res = await fetch(`${this.baseUrl}/rest/v1/plants`, {
      method: 'POST',
      headers: this.headers(auth.accessToken, {Prefer: 'return=representation'}),
      body: JSON.stringify({
        user_id: auth.userId,
        common_name: payload.commonName,
        botanical_name: payload.botanicalName ?? null,
        location: payload.location,
        room_category: payload.roomCategory,
        light_level: payload.lightLevel,
        humidity_percent: payload.humidityPercent,
        image_url: payload.imageUrl ?? null,
        avatar_key: payload.avatarKey,
        watering_frequency_days: payload.wateringFrequencyDays,
        fertilizing_frequency_days: payload.fertilizingFrequencyDays,
        last_watered_at: payload.lastWateredAt,
        last_fertilized_at: payload.lastFertilizedAt,
        notes: payload.notes ?? null,
      }),
    });
    if (!res.ok) {
      throw new Error(`Supabase createPlant error: ${res.status}`);
    }
    const createdRows = (await res.json()) as Record<string, unknown>[];
    const plantId = String(createdRows[0]['id']);

    if (payload.substrate.length > 0) {
      const subRes = await fetch(`${this.baseUrl}/rest/v1/substrate_components`, {
        method: 'POST',
        headers: this.headers(auth.accessToken),
        body: JSON.stringify(
          payload.substrate.map((item, idx) => ({
            plant_id: plantId,
            ingredient_name: item.name,
            percentage: item.percentage,
            color_hex: item.color,
            sort_order: idx,
          })),
        ),
      });
      if (!subRes.ok) {
        throw new Error(`Supabase createSubstrate error: ${subRes.status}`);
      }
    }

    const initialLogs: Record<string, unknown>[] = [];
    if (payload.lastWateredAt) {
      initialLogs.push({
        plant_id: plantId,
        care_type: 'watering',
        performed_at: normalizeIsoDate(payload.lastWateredAt),
        notes: 'Registro inicial de riego',
      });
    }
    if (payload.lastFertilizedAt) {
      initialLogs.push({
        plant_id: plantId,
        care_type: 'fertilizing',
        performed_at: normalizeIsoDate(payload.lastFertilizedAt),
        fertilizer_name: 'Registro inicial',
      });
    }
    if (initialLogs.length > 0) {
      await fetch(`${this.baseUrl}/rest/v1/care_logs`, {
        method: 'POST',
        headers: this.headers(auth.accessToken),
        body: JSON.stringify(initialLogs),
      });
    }

    const full = await this.getPlant(plantId, auth);
    if (!full) throw new Error('No se pudo recuperar la planta creada');
    return full;
  }

  async updatePlant(
    id: string,
    payload: UpdatePlantPayload,
    auth: PlantAuthContext,
  ): Promise<Plant | null> {
    const existing = await this.getPlant(id, auth);
    if (!existing) return null;

    const encodedId = encodeURIComponent(id);
    const encodedUserId = encodeURIComponent(auth.userId);
    const patchBody: Record<string, unknown> = {};
    if (payload.commonName !== undefined) patchBody['common_name'] = payload.commonName;
    if (payload.botanicalName !== undefined) {
      patchBody['botanical_name'] = payload.botanicalName ?? null;
    }
    if (payload.location !== undefined) patchBody['location'] = payload.location;
    if (payload.roomCategory !== undefined) {
      patchBody['room_category'] = payload.roomCategory;
    }
    if (payload.lightLevel !== undefined) patchBody['light_level'] = payload.lightLevel;
    if (payload.humidityPercent !== undefined) {
      patchBody['humidity_percent'] = payload.humidityPercent;
    }
    if (payload.imageUrl !== undefined) {
      patchBody['image_url'] = payload.imageUrl ?? null;
    }
    if (payload.avatarKey !== undefined) patchBody['avatar_key'] = payload.avatarKey;
    if (payload.wateringFrequencyDays !== undefined) {
      patchBody['watering_frequency_days'] = payload.wateringFrequencyDays;
    }
    if (payload.fertilizingFrequencyDays !== undefined) {
      patchBody['fertilizing_frequency_days'] = payload.fertilizingFrequencyDays;
    }
    if (payload.notes !== undefined) patchBody['notes'] = payload.notes ?? null;

    if (Object.keys(patchBody).length > 0) {
      const res = await fetch(
        `${this.baseUrl}/rest/v1/plants?id=eq.${encodedId}&user_id=eq.${encodedUserId}`,
        {
          method: 'PATCH',
          headers: this.headers(auth.accessToken),
          body: JSON.stringify(patchBody),
        },
      );
      if (!res.ok) throw new Error(`Supabase updatePlant error: ${res.status}`);
    }

    if (payload.substrate) {
      const delSubRes = await fetch(
        `${this.baseUrl}/rest/v1/substrate_components?plant_id=eq.${encodedId}`,
        {
          method: 'DELETE',
          headers: this.headers(auth.accessToken),
        },
      );
      if (!delSubRes.ok) {
        throw new Error(`Supabase deleteSubstrate error: ${delSubRes.status}`);
      }
      if (payload.substrate.length > 0) {
        const insSubRes = await fetch(
          `${this.baseUrl}/rest/v1/substrate_components`,
          {
            method: 'POST',
            headers: this.headers(auth.accessToken),
            body: JSON.stringify(
              payload.substrate.map((item, idx) => ({
                plant_id: id,
                ingredient_name: item.name,
                percentage: item.percentage,
                color_hex: item.color,
                sort_order: idx,
              })),
            ),
          },
        );
        if (!insSubRes.ok) {
          throw new Error(`Supabase insertSubstrate error: ${insSubRes.status}`);
        }
      }
    }

    return this.getPlant(id, auth);
  }

  async deletePlant(id: string, auth: PlantAuthContext): Promise<boolean> {
    const existing = await this.getPlant(id, auth);
    if (!existing) return false;

    const encodedId = encodeURIComponent(id);
    const encodedUserId = encodeURIComponent(auth.userId);
    const res = await fetch(
      `${this.baseUrl}/rest/v1/plants?id=eq.${encodedId}&user_id=eq.${encodedUserId}`,
      {
        method: 'DELETE',
        headers: this.headers(auth.accessToken),
      },
    );
    return res.ok;
  }

  async addCareLog(
    plantId: string,
    payload: CreateCareLogPayload,
    auth: PlantAuthContext,
  ): Promise<Plant | null> {
    const existing = await this.getPlant(plantId, auth);
    if (!existing) return null;

    const encodedId = encodeURIComponent(plantId);
    const encodedUserId = encodeURIComponent(auth.userId);
    const performedAt = normalizeIsoDate(payload.performedAt || getTodayIsoDate());

    const res = await fetch(`${this.baseUrl}/rest/v1/care_logs`, {
      method: 'POST',
      headers: this.headers(auth.accessToken),
      body: JSON.stringify({
        plant_id: plantId,
        care_type: payload.type,
        performed_at: performedAt,
        fertilizer_name: payload.fertilizerName ?? null,
        pest_or_issue: payload.pestOrIssue ?? null,
        product_name: payload.productName ?? null,
        dosage: payload.dosage ?? null,
        notes: payload.notes ?? null,
      }),
    });
    if (!res.ok) throw new Error(`Supabase addCareLog error: ${res.status}`);

    if (
      (payload.type === 'watering' && performedAt >= existing.lastWateredAt) ||
      (payload.type === 'fertilizing' && performedAt >= existing.lastFertilizedAt)
    ) {
      const col =
        payload.type === 'watering' ? 'last_watered_at' : 'last_fertilized_at';
      await fetch(
        `${this.baseUrl}/rest/v1/plants?id=eq.${encodedId}&user_id=eq.${encodedUserId}`,
        {
          method: 'PATCH',
          headers: this.headers(auth.accessToken),
          body: JSON.stringify({[col]: performedAt}),
        },
      );
    }

    return this.getPlant(plantId, auth);
  }

  async deleteCareLog(
    plantId: string,
    logId: string,
    auth: PlantAuthContext,
  ): Promise<Plant | null> {
    const existing = await this.getPlant(plantId, auth);
    if (!existing) return null;

    const targetLog = existing.careLogs.find((l) => l.id === logId);
    if (!targetLog) return null;

    const encodedPlantId = encodeURIComponent(plantId);
    const encodedLogId = encodeURIComponent(logId);
    const encodedUserId = encodeURIComponent(auth.userId);

    const res = await fetch(
      `${this.baseUrl}/rest/v1/care_logs?id=eq.${encodedLogId}&plant_id=eq.${encodedPlantId}`,
      {
        method: 'DELETE',
        headers: this.headers(auth.accessToken),
      },
    );
    if (!res.ok) throw new Error(`Supabase deleteCareLog error: ${res.status}`);

    const updated = await this.getPlant(plantId, auth);
    if (!updated) return null;

    if (targetLog.type === 'watering' || targetLog.type === 'fertilizing') {
      const latestWatering = updated.careLogs
        .filter((l) => l.type === 'watering')
        .map((l) => l.performedAt)
        .sort((a, b) => b.localeCompare(a))[0];

      const latestFertilizing = updated.careLogs
        .filter((l) => l.type === 'fertilizing')
        .map((l) => l.performedAt)
        .sort((a, b) => b.localeCompare(a))[0];

      const patch: Record<string, string> = {};
      if (latestWatering && latestWatering !== updated.lastWateredAt) {
        patch['last_watered_at'] = latestWatering;
      }
      if (latestFertilizing && latestFertilizing !== updated.lastFertilizedAt) {
        patch['last_fertilized_at'] = latestFertilizing;
      }

      if (Object.keys(patch).length > 0) {
        await fetch(
          `${this.baseUrl}/rest/v1/plants?id=eq.${encodedPlantId}&user_id=eq.${encodedUserId}`,
          {
            method: 'PATCH',
            headers: this.headers(auth.accessToken),
            body: JSON.stringify(patch),
          },
        );
        return this.getPlant(plantId, auth);
      }
    }

    return updated;
  }
}

export function createPlantPersistence(): SupabaseRestPlantStore | null {
  const cfg = getSupabaseAuthConfig();
  if (!cfg) return null;
  return new SupabaseRestPlantStore(cfg.url, cfg.anonKey);
}
