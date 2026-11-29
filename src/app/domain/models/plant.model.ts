export type LightLevel =
  | 'Luz directa'
  | 'Indirecta brillante'
  | 'Indirecta media'
  | 'Sombra parcial';

export const LIGHT_LEVELS: readonly LightLevel[] = [
  'Luz directa',
  'Indirecta brillante',
  'Indirecta media',
  'Sombra parcial',
];

export type AvatarKey =
  | 'monstera'
  | 'ficus'
  | 'calathea'
  | 'pothos'
  | 'sansevieria';

export type CareLogType = 'watering' | 'fertilizing' | 'medication';

export interface SubstrateIngredient {
  id: string;
  name: string;
  percentage: number;
  color: string;
}

export interface CareLog {
  id: string;
  plantId: string;
  type: CareLogType;
  performedAt: string; // YYYY-MM-DD
  fertilizerName?: string;
  pestOrIssue?: string;
  productName?: string;
  dosage?: string;
  notes?: string;
  createdAt: string;
}

export interface Plant {
  id: string;
  commonName: string;
  botanicalName?: string;
  location: string;
  roomCategory: string;
  lightLevel: LightLevel;
  humidityPercent: number;
  imageUrl?: string;
  avatarKey: AvatarKey;
  wateringFrequencyDays: number;
  fertilizingFrequencyDays: number;
  lastWateredAt: string; // YYYY-MM-DD
  lastFertilizedAt: string; // YYYY-MM-DD
  substrate: SubstrateIngredient[];
  careLogs: CareLog[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type CareUrgency = 'overdue' | 'today' | 'soon' | 'healthy';

export interface PlantStatusSummary {
  label: string;
  urgency: CareUrgency;
  primaryType: 'watering' | 'fertilizing';
  nextWateringDate: string;
  nextFertilizingDate: string;
  daysUntilWatering: number;
  daysUntilFertilizing: number;
}

export interface ScheduledCareEvent {
  id: string;
  plantId: string;
  plantName: string;
  location: string;
  type: 'watering' | 'fertilizing';
  scheduledDate: string; // YYYY-MM-DD
  daysFromToday: number;
  isOverdue: boolean;
  isToday: boolean;
}

export interface CreatePlantPayload {
  commonName: string;
  botanicalName?: string;
  location: string;
  roomCategory: string;
  lightLevel: LightLevel;
  humidityPercent: number;
  imageUrl?: string;
  avatarKey: AvatarKey;
  wateringFrequencyDays: number;
  fertilizingFrequencyDays: number;
  lastWateredAt: string;
  lastFertilizedAt: string;
  substrate: SubstrateIngredient[];
  notes?: string;
}

export interface UpdatePlantPayload {
  commonName?: string;
  botanicalName?: string;
  location?: string;
  roomCategory?: string;
  lightLevel?: LightLevel;
  humidityPercent?: number;
  imageUrl?: string;
  avatarKey?: AvatarKey;
  wateringFrequencyDays?: number;
  fertilizingFrequencyDays?: number;
  substrate?: SubstrateIngredient[];
  notes?: string;
}

export interface CreateCareLogPayload {
  type: CareLogType;
  performedAt: string;
  fertilizerName?: string;
  pestOrIssue?: string;
  productName?: string;
  dosage?: string;
  notes?: string;
}

export const SUBSTRATE_PALETTE: readonly string[] = [
  '#1F5C4D', // Enebro profundo
  '#C85A3B', // Terracota tostada
  '#D49B42', // Ocre ámbar
  '#3A7CA5', // Cobalto mineral
  '#7D5A44', // Corteza umber
  '#8D5B6E', // Arcilla ciruela
  '#749C75', // Liquen salvia
];

export const COMMON_SUBSTRATE_INGREDIENTS: readonly string[] = [
  'Fibra de coco',
  'Perlita',
  'Corteza de pino',
  'Humus de lombriz',
  'Turba rubia',
  'Arlita / Arcilla expandida',
  'Piedra pómez',
  'Carbón vegetal activo',
];

export const ROOM_CATEGORIES: readonly string[] = [
  'Salón',
  'Dormitorio',
  'Estudio',
  'Cocina',
  'Baño',
  'Pasillo',
  'Balcón interior',
];

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function normalizeIsoDate(input: string): string {
  if (!input || input.length < 10) {
    return getTodayIsoDate();
  }
  return input.slice(0, 10);
}

export function parseIsoDateParts(isoDate: string): {
  year: number;
  month: number;
  day: number;
} {
  const clean = normalizeIsoDate(isoDate);
  const [y, m, d] = clean.split('-').map((part) => Number.parseInt(part, 10));
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) ? m : 1,
    day: Number.isFinite(d) ? d : 1,
  };
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const {year, month, day} = parseIsoDateParts(isoDate);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysIso(targetIso: string, baseIso: string): number {
  const t = parseIsoDateParts(targetIso);
  const b = parseIsoDateParts(baseIso);
  const tMs = Date.UTC(t.year, t.month - 1, t.day);
  const bMs = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((tMs - bMs) / 86_400_000);
}

export function getLastCareDate(
  plant: Plant,
  type: 'watering' | 'fertilizing',
): string {
  const matching = plant.careLogs
    .filter((log) => log.type === type)
    .map((log) => normalizeIsoDate(log.performedAt))
    .sort((a, b) => b.localeCompare(a));

  if (matching.length > 0) {
    return matching[0];
  }

  return type === 'watering'
    ? normalizeIsoDate(plant.lastWateredAt)
    : normalizeIsoDate(plant.lastFertilizedAt);
}

export function computePlantStatus(
  plant: Plant,
  todayIso: string = getTodayIsoDate(),
): PlantStatusSummary {
  const lastWater = getLastCareDate(plant, 'watering');
  const lastFert = getLastCareDate(plant, 'fertilizing');

  const nextWateringDate = addDaysToIsoDate(
    lastWater,
    Math.max(1, plant.wateringFrequencyDays),
  );
  const nextFertilizingDate = addDaysToIsoDate(
    lastFert,
    Math.max(1, plant.fertilizingFrequencyDays),
  );

  const daysUntilWatering = diffDaysIso(nextWateringDate, todayIso);
  const daysUntilFertilizing = diffDaysIso(nextFertilizingDate, todayIso);

  if (daysUntilWatering < 0) {
    const overdueDays = Math.abs(daysUntilWatering);
    return {
      label:
        overdueDays === 1
          ? 'Riego atrasado 1 día'
          : `Riego atrasado ${overdueDays} días`,
      urgency: 'overdue',
      primaryType: 'watering',
      nextWateringDate,
      nextFertilizingDate,
      daysUntilWatering,
      daysUntilFertilizing,
    };
  }

  if (daysUntilWatering === 0) {
    return {
      label: 'Regar hoy',
      urgency: 'today',
      primaryType: 'watering',
      nextWateringDate,
      nextFertilizingDate,
      daysUntilWatering,
      daysUntilFertilizing,
    };
  }

  if (daysUntilFertilizing <= 0) {
    return {
      label:
        daysUntilFertilizing === 0
          ? 'Fertilizar hoy'
          : 'Fertilizar pronto',
      urgency: 'today',
      primaryType: 'fertilizing',
      nextWateringDate,
      nextFertilizingDate,
      daysUntilWatering,
      daysUntilFertilizing,
    };
  }

  if (daysUntilWatering <= 2) {
    return {
      label:
        daysUntilWatering === 1 ? 'Regar mañana' : `Regar en ${daysUntilWatering} días`,
      urgency: 'soon',
      primaryType: 'watering',
      nextWateringDate,
      nextFertilizingDate,
      daysUntilWatering,
      daysUntilFertilizing,
    };
  }

  if (daysUntilFertilizing <= 3) {
    return {
      label: 'Fertilizar pronto',
      urgency: 'soon',
      primaryType: 'fertilizing',
      nextWateringDate,
      nextFertilizingDate,
      daysUntilWatering,
      daysUntilFertilizing,
    };
  }

  return {
    label: `Regar en ${daysUntilWatering} días`,
    urgency: 'healthy',
    primaryType: 'watering',
    nextWateringDate,
    nextFertilizingDate,
    daysUntilWatering,
    daysUntilFertilizing,
  };
}

/**
 * Generates projected watering and fertilizing events across a target date range
 * based on each plant's last care record and configured frequency.
 */
export function buildScheduledEventsInRange(
  plants: Plant[],
  rangeStartIso: string,
  rangeEndIso: string,
  todayIso: string = getTodayIsoDate(),
): ScheduledCareEvent[] {
  const events: ScheduledCareEvent[] = [];

  for (const plant of plants) {
    const cycles: {
      type: 'watering' | 'fertilizing';
      lastDate: string;
      freq: number;
    }[] = [
      {
        type: 'watering',
        lastDate: getLastCareDate(plant, 'watering'),
        freq: Math.max(1, plant.wateringFrequencyDays),
      },
      {
        type: 'fertilizing',
        lastDate: getLastCareDate(plant, 'fertilizing'),
        freq: Math.max(1, plant.fertilizingFrequencyDays),
      },
    ];

    for (const cycle of cycles) {
      let nextDate = addDaysToIsoDate(cycle.lastDate, cycle.freq);

      // Include overdue event once at its actual due date if overdue, or project forward
      if (diffDaysIso(nextDate, rangeStartIso) < 0) {
        // Still surface if it's overdue relative to today and falls within reasonable window
        const daysFromToday = diffDaysIso(nextDate, todayIso);
        if (daysFromToday < 0 && diffDaysIso(todayIso, rangeEndIso) <= 0 && diffDaysIso(todayIso, rangeStartIso) >= 0) {
          // Overdue tasks are also shown on today or in the weekly list; advance to first date inside range
        }
        while (diffDaysIso(nextDate, rangeStartIso) < 0) {
          nextDate = addDaysToIsoDate(nextDate, cycle.freq);
        }
      }

      let guard = 0;
      while (diffDaysIso(nextDate, rangeEndIso) <= 0 && guard < 60) {
        const daysFromToday = diffDaysIso(nextDate, todayIso);
        events.push({
          id: `${plant.id}__${cycle.type}__${nextDate}`,
          plantId: plant.id,
          plantName: plant.commonName,
          location: plant.location,
          type: cycle.type,
          scheduledDate: nextDate,
          daysFromToday,
          isOverdue: daysFromToday < 0,
          isToday: daysFromToday === 0,
        });
        nextDate = addDaysToIsoDate(nextDate, cycle.freq);
        guard++;
      }
    }
  }

  return events.sort((a, b) => {
    const dateCmp = a.scheduledDate.localeCompare(b.scheduledDate);
    if (dateCmp !== 0) return dateCmp;
    if (a.type !== b.type) return a.type === 'watering' ? -1 : 1;
    return a.plantName.localeCompare(b.plantName);
  });
}

export function buildNextCareEvents(
  plants: Plant[],
  todayIso: string = getTodayIsoDate(),
): ScheduledCareEvent[] {
  const events: ScheduledCareEvent[] = [];

  for (const plant of plants) {
    const status = computePlantStatus(plant, todayIso);

    events.push({
      id: `${plant.id}__watering__${status.nextWateringDate}`,
      plantId: plant.id,
      plantName: plant.commonName,
      location: plant.location,
      type: 'watering',
      scheduledDate: status.nextWateringDate,
      daysFromToday: status.daysUntilWatering,
      isOverdue: status.daysUntilWatering < 0,
      isToday: status.daysUntilWatering === 0,
    });

    events.push({
      id: `${plant.id}__fertilizing__${status.nextFertilizingDate}`,
      plantId: plant.id,
      plantName: plant.commonName,
      location: plant.location,
      type: 'fertilizing',
      scheduledDate: status.nextFertilizingDate,
      daysFromToday: status.daysUntilFertilizing,
      isOverdue: status.daysUntilFertilizing < 0,
      isToday: status.daysUntilFertilizing === 0,
    });
  }

  return events.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
}

export function formatSpanishDate(isoDate: string): string {
  const {year, month, day} = parseIsoDateParts(isoDate);
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatShortSpanishDate(isoDate: string): string {
  const {year, month, day} = parseIsoDateParts(isoDate);
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}
