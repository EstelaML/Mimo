import {randomUUID} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {
  CareLog,
  CreateCareLogPayload,
  CreatePlantPayload,
  getTodayIsoDate,
  normalizeIsoDate,
  Plant,
  UpdatePlantPayload,
} from '../app/domain/models/plant.model';
import {createStarterPlants} from './seed-plants';

const IS_VERCEL = Boolean(process.env['VERCEL']);
const DATA_FILE_PATH = IS_VERCEL
  ? join(tmpdir(), 'botanica-hogar-plants-db.json')
  : join(process.cwd(), 'data', 'plants-db.json');

interface DbSchema {
  plants: Plant[];
}

function getSupabaseConfig(): {url: string; key: string} | null {
  const url = process.env['SUPABASE_URL']?.trim();
  const key = (
    process.env['SUPABASE_SERVICE_ROLE_KEY'] ||
    process.env['SUPABASE_ANON_KEY']
  )?.trim();

  if (url && key && url.startsWith('https://')) {
    return {url: url.replace(/\/$/, ''), key};
  }
  return null;
}

class LocalJsonPlantStore {
  private memoryCache: DbSchema | null = null;

  private load(): DbSchema {
    if (this.memoryCache && IS_VERCEL) {
      return this.memoryCache;
    }

    try {
      if (existsSync(DATA_FILE_PATH)) {
        const raw = readFileSync(DATA_FILE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as DbSchema;
        if (Array.isArray(parsed.plants)) {
          this.memoryCache = parsed;
          return parsed;
        }
      }
    } catch (error) {
      console.error('Error leyendo almacén local de plantas:', error);
    }

    const seeded: DbSchema = {plants: createStarterPlants()};
    this.memoryCache = seeded;
    this.save(seeded);
    return seeded;
  }

  private save(data: DbSchema): void {
    this.memoryCache = data;
    try {
      const dir = dirname(DATA_FILE_PATH);
      if (!existsSync(dir)) {
        mkdirSync(dir, {recursive: true});
      }
      writeFileSync(DATA_FILE_PATH, JSON.stringify(data, null, 2), 'utf-8');
    } catch (error) {
      console.warn('No se pudo persistir en disco (usando memoria):', error);
    }
  }

  async listPlants(): Promise<Plant[]> {
    return this.load().plants;
  }

  async getPlant(id: string): Promise<Plant | null> {
    const {plants} = this.load();
    return plants.find((p) => p.id === id) ?? null;
  }

  async createPlant(payload: CreatePlantPayload): Promise<Plant> {
    const db = this.load();
    const nowIso = new Date().toISOString();
    const plantId = randomUUID();

    const initialLogs: CareLog[] = [];
    if (payload.lastWateredAt) {
      initialLogs.push({
        id: randomUUID(),
        plantId,
        type: 'watering',
        performedAt: normalizeIsoDate(payload.lastWateredAt),
        notes: 'Registro inicial de riego',
        createdAt: nowIso,
      });
    }
    if (payload.lastFertilizedAt) {
      initialLogs.push({
        id: randomUUID(),
        plantId,
        type: 'fertilizing',
        performedAt: normalizeIsoDate(payload.lastFertilizedAt),
        fertilizerName: 'Registro inicial',
        createdAt: nowIso,
      });
    }

    const newPlant: Plant = {
      id: plantId,
      commonName: payload.commonName,
      botanicalName: payload.botanicalName,
      location: payload.location,
      roomCategory: payload.roomCategory,
      lightLevel: payload.lightLevel,
      humidityPercent: payload.humidityPercent,
      imageUrl: payload.imageUrl,
      avatarKey: payload.avatarKey,
      wateringFrequencyDays: payload.wateringFrequencyDays,
      fertilizingFrequencyDays: payload.fertilizingFrequencyDays,
      lastWateredAt: normalizeIsoDate(payload.lastWateredAt),
      lastFertilizedAt: normalizeIsoDate(payload.lastFertilizedAt),
      substrate: payload.substrate,
      careLogs: initialLogs,
      notes: payload.notes,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.plants.unshift(newPlant);
    this.save(db);
    return newPlant;
  }

  async updatePlant(
    id: string,
    payload: UpdatePlantPayload,
  ): Promise<Plant | null> {
    const db = this.load();
    const index = db.plants.findIndex((p) => p.id === id);
    if (index === -1) return null;

    const current = db.plants[index];
    const updated: Plant = {
      ...current,
      ...payload,
      updatedAt: new Date().toISOString(),
    };
    db.plants[index] = updated;
    this.save(db);
    return updated;
  }

  async deletePlant(id: string): Promise<boolean> {
    const db = this.load();
    const next = db.plants.filter((p) => p.id !== id);
    if (next.length === db.plants.length) return false;
    db.plants = next;
    this.save(db);
    return true;
  }

  async addCareLog(
    plantId: string,
    payload: CreateCareLogPayload,
  ): Promise<Plant | null> {
    const db = this.load();
    const index = db.plants.findIndex((p) => p.id === plantId);
    if (index === -1) return null;

    const plant = db.plants[index];
    const performedAt = normalizeIsoDate(payload.performedAt || getTodayIsoDate());
    const newLog: CareLog = {
      id: randomUUID(),
      plantId,
      type: payload.type,
      performedAt,
      fertilizerName: payload.fertilizerName,
      pestOrIssue: payload.pestOrIssue,
      productName: payload.productName,
      dosage: payload.dosage,
      notes: payload.notes,
      createdAt: new Date().toISOString(),
    };

    const nextLogs = [newLog, ...plant.careLogs].sort((a, b) =>
      b.performedAt.localeCompare(a.performedAt),
    );

    let lastWateredAt = plant.lastWateredAt;
    let lastFertilizedAt = plant.lastFertilizedAt;
    if (payload.type === 'watering' && performedAt >= plant.lastWateredAt) {
      lastWateredAt = performedAt;
    }
    if (payload.type === 'fertilizing' && performedAt >= plant.lastFertilizedAt) {
      lastFertilizedAt = performedAt;
    }

    const updated: Plant = {
      ...plant,
      lastWateredAt,
      lastFertilizedAt,
      careLogs: nextLogs,
      updatedAt: new Date().toISOString(),
    };
    db.plants[index] = updated;
    this.save(db);
    return updated;
  }

  async deleteCareLog(plantId: string, logId: string): Promise<Plant | null> {
    const db = this.load();
    const index = db.plants.findIndex((p) => p.id === plantId);
    if (index === -1) return null;

    const plant = db.plants[index];
    const nextLogs = plant.careLogs.filter((log) => log.id !== logId);

    const latestWatering = nextLogs
      .filter((l) => l.type === 'watering')
      .map((l) => l.performedAt)
      .sort((a, b) => b.localeCompare(a))[0];

    const latestFertilizing = nextLogs
      .filter((l) => l.type === 'fertilizing')
      .map((l) => l.performedAt)
      .sort((a, b) => b.localeCompare(a))[0];

    const updated: Plant = {
      ...plant,
      careLogs: nextLogs,
      lastWateredAt: latestWatering ?? plant.lastWateredAt,
      lastFertilizedAt: latestFertilizing ?? plant.lastFertilizedAt,
      updatedAt: new Date().toISOString(),
    };
    db.plants[index] = updated;
    this.save(db);
    return updated;
  }
}

/**
 * Optional Supabase PostgREST adapter activated automatically when
 * SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY) are configured.
 */
class SupabaseRestPlantStore {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      apikey: this.apiKey,
      Authorization: `Bearer ${this.apiKey}`,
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
      botanicalName: row['botanical_name'] ? String(row['botanical_name']) : undefined,
      location: String(row['location']),
      roomCategory: String(row['room_category'] ?? 'Salón'),
      lightLevel: row['light_level'] as Plant['lightLevel'],
      humidityPercent: Number(row['humidity_percent'] ?? 50),
      imageUrl: row['image_url'] ? String(row['image_url']) : undefined,
      avatarKey: (row['avatar_key'] as Plant['avatarKey']) ?? 'monstera',
      wateringFrequencyDays: Number(row['watering_frequency_days'] ?? 7),
      fertilizingFrequencyDays: Number(row['fertilizing_frequency_days'] ?? 30),
      lastWateredAt: normalizeIsoDate(String(row['last_watered_at'] ?? getTodayIsoDate())),
      lastFertilizedAt: normalizeIsoDate(String(row['last_fertilized_at'] ?? getTodayIsoDate())),
      notes: row['notes'] ? String(row['notes']) : undefined,
      substrate: substrateRows
        .sort((a, b) => Number(a['sort_order'] ?? 0) - Number(b['sort_order'] ?? 0))
        .map((s) => ({
          id: String(s['id']),
          name: String(s['ingredient_name']),
          percentage: Number(s['percentage']),
          color: String(s['color_hex'] ?? '#4A7C59'),
        })),
      careLogs: logRows
        .sort((a, b) =>
          String(b['performed_at'] ?? '').localeCompare(String(a['performed_at'] ?? '')),
        )
        .map((l) => ({
          id: String(l['id']),
          plantId: String(l['plant_id']),
          type: l['care_type'] as CareLog['type'],
          performedAt: normalizeIsoDate(String(l['performed_at'])),
          fertilizerName: l['fertilizer_name'] ? String(l['fertilizer_name']) : undefined,
          pestOrIssue: l['pest_or_issue'] ? String(l['pest_or_issue']) : undefined,
          productName: l['product_name'] ? String(l['product_name']) : undefined,
          dosage: l['dosage'] ? String(l['dosage']) : undefined,
          notes: l['notes'] ? String(l['notes']) : undefined,
          createdAt: String(l['created_at'] ?? new Date().toISOString()),
        })),
      createdAt: String(row['created_at'] ?? new Date().toISOString()),
      updatedAt: String(row['updated_at'] ?? new Date().toISOString()),
    };
  }

  async listPlants(): Promise<Plant[]> {
    const res = await fetch(
      `${this.baseUrl}/rest/v1/plants?select=*,substrate_components(*),care_logs(*)&order=created_at.desc`,
      {headers: this.headers()},
    );
    if (!res.ok) {
      throw new Error(`Supabase listPlants error: ${res.status}`);
    }
    const rows = (await res.json()) as Record<string, unknown>[];
    return rows.map((r) => this.mapRowToPlant(r));
  }

  async getPlant(id: string): Promise<Plant | null> {
    const encodedId = encodeURIComponent(id);
    const res = await fetch(
      `${this.baseUrl}/rest/v1/plants?id=eq.${encodedId}&select=*,substrate_components(*),care_logs(*)`,
      {headers: this.headers()},
    );
    if (!res.ok) {
      throw new Error(`Supabase getPlant error: ${res.status}`);
    }
    const rows = (await res.json()) as Record<string, unknown>[];
    return rows[0] ? this.mapRowToPlant(rows[0]) : null;
  }

  async createPlant(payload: CreatePlantPayload): Promise<Plant> {
    const res = await fetch(`${this.baseUrl}/rest/v1/plants`, {
      method: 'POST',
      headers: this.headers({Prefer: 'return=representation'}),
      body: JSON.stringify({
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
      await fetch(`${this.baseUrl}/rest/v1/substrate_components`, {
        method: 'POST',
        headers: this.headers(),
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
    }

    const full = await this.getPlant(plantId);
    if (!full) throw new Error('No se pudo recuperar la planta creada');
    return full;
  }

  async updatePlant(
    id: string,
    payload: UpdatePlantPayload,
  ): Promise<Plant | null> {
    const encodedId = encodeURIComponent(id);
    const patchBody: Record<string, unknown> = {};
    if (payload.commonName !== undefined) patchBody['common_name'] = payload.commonName;
    if (payload.botanicalName !== undefined) patchBody['botanical_name'] = payload.botanicalName;
    if (payload.location !== undefined) patchBody['location'] = payload.location;
    if (payload.roomCategory !== undefined) patchBody['room_category'] = payload.roomCategory;
    if (payload.lightLevel !== undefined) patchBody['light_level'] = payload.lightLevel;
    if (payload.humidityPercent !== undefined) patchBody['humidity_percent'] = payload.humidityPercent;
    if (payload.imageUrl !== undefined) patchBody['image_url'] = payload.imageUrl;
    if (payload.avatarKey !== undefined) patchBody['avatar_key'] = payload.avatarKey;
    if (payload.wateringFrequencyDays !== undefined) {
      patchBody['watering_frequency_days'] = payload.wateringFrequencyDays;
    }
    if (payload.fertilizingFrequencyDays !== undefined) {
      patchBody['fertilizing_frequency_days'] = payload.fertilizingFrequencyDays;
    }
    if (payload.notes !== undefined) patchBody['notes'] = payload.notes;

    if (Object.keys(patchBody).length > 0) {
      const res = await fetch(`${this.baseUrl}/rest/v1/plants?id=eq.${encodedId}`, {
        method: 'PATCH',
        headers: this.headers(),
        body: JSON.stringify(patchBody),
      });
      if (!res.ok) throw new Error(`Supabase updatePlant error: ${res.status}`);
    }

    if (payload.substrate) {
      await fetch(`${this.baseUrl}/rest/v1/substrate_components?plant_id=eq.${encodedId}`, {
        method: 'DELETE',
        headers: this.headers(),
      });
      if (payload.substrate.length > 0) {
        await fetch(`${this.baseUrl}/rest/v1/substrate_components`, {
          method: 'POST',
          headers: this.headers(),
          body: JSON.stringify(
            payload.substrate.map((item, idx) => ({
              plant_id: id,
              ingredient_name: item.name,
              percentage: item.percentage,
              color_hex: item.color,
              sort_order: idx,
            })),
          ),
        });
      }
    }

    return this.getPlant(id);
  }

  async deletePlant(id: string): Promise<boolean> {
    const encodedId = encodeURIComponent(id);
    const res = await fetch(`${this.baseUrl}/rest/v1/plants?id=eq.${encodedId}`, {
      method: 'DELETE',
      headers: this.headers(),
    });
    return res.ok;
  }

  async addCareLog(
    plantId: string,
    payload: CreateCareLogPayload,
  ): Promise<Plant | null> {
    const encodedId = encodeURIComponent(plantId);
    const performedAt = normalizeIsoDate(payload.performedAt || getTodayIsoDate());

    const res = await fetch(`${this.baseUrl}/rest/v1/care_logs`, {
      method: 'POST',
      headers: this.headers(),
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

    if (payload.type === 'watering' || payload.type === 'fertilizing') {
      const col = payload.type === 'watering' ? 'last_watered_at' : 'last_fertilized_at';
      await fetch(`${this.baseUrl}/rest/v1/plants?id=eq.${encodedId}`, {
        method: 'PATCH',
        headers: this.headers(),
        body: JSON.stringify({[col]: performedAt}),
      });
    }

    return this.getPlant(plantId);
  }

  async deleteCareLog(plantId: string, logId: string): Promise<Plant | null> {
    const res = await fetch(
      `${this.baseUrl}/rest/v1/care_logs?id=eq.${encodeURIComponent(logId)}`,
      {
        method: 'DELETE',
        headers: this.headers(),
      },
    );
    if (!res.ok) throw new Error(`Supabase deleteCareLog error: ${res.status}`);
    return this.getPlant(plantId);
  }
}

export function createPlantPersistence() {
  const supabaseCfg = getSupabaseConfig();
  if (supabaseCfg) {
    return new SupabaseRestPlantStore(supabaseCfg.url, supabaseCfg.key);
  }
  return new LocalJsonPlantStore();
}
