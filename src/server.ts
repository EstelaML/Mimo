import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import {join} from 'node:path';
import {
  AvatarKey,
  CreateCareLogPayload,
  CreatePlantPayload,
  getTodayIsoDate,
  LIGHT_LEVELS,
  LightLevel,
  SubstrateIngredient,
  UpdatePlantPayload,
} from './app/domain/models/plant.model';
import {createPlantPersistence} from './server/plant-persistence';

const browserDistFolder = join(import.meta.dirname, '../browser');

const allowedHosts = [
  'localhost',
  '127.0.0.1',
  '*.vercel.app',
  process.env['VERCEL_URL'],
  process.env['VERCEL_BRANCH_URL'],
  process.env['VERCEL_PROJECT_PRODUCTION_URL'],
].filter((h): h is string => Boolean(h && h.trim()));

if (process.env['APP_URL']) {
  try {
    allowedHosts.push(new URL(process.env['APP_URL']).hostname);
  } catch {
    // ignore invalid APP_URL
  }
}

const app = express();
const angularApp = new AngularNodeAppEngine({allowedHosts});
const persistence = createPlantPersistence();

app.use(express.json({limit: '4mb'}));

function isSafeImageUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  return false;
}

function validateSubstrate(substrate: unknown): SubstrateIngredient[] | null {
  if (!Array.isArray(substrate) || substrate.length === 0) return null;
  const parsed: SubstrateIngredient[] = [];
  let sum = 0;

  for (const item of substrate) {
    if (!item || typeof item !== 'object') return null;
    const rec = item as Record<string, unknown>;
    const name = typeof rec['name'] === 'string' ? rec['name'].trim() : '';
    const percentage = Number(rec['percentage']);
    const color =
      typeof rec['color'] === 'string' && /^#[0-9A-Fa-f]{6}$/.test(rec['color'])
        ? rec['color']
        : '#4A7C59';
    if (!name || !Number.isInteger(percentage) || percentage < 1 || percentage > 100) {
      return null;
    }
    sum += percentage;
    parsed.push({
      id:
        typeof rec['id'] === 'string' && rec['id'].trim()
          ? rec['id'].trim()
          : `sub-${parsed.length + 1}`,
      name,
      percentage,
      color,
    });
  }

  return sum === 100 ? parsed : null;
}

const VALID_AVATARS = new Set<AvatarKey>([
  'monstera',
  'ficus',
  'calathea',
  'pothos',
  'sansevieria',
]);

// =============================================================================
// REST API: Plantas, Sustratos, Bitácora y Calendario
// =============================================================================

app.get('/api/plants', async (_req, res) => {
  try {
    const plants = await persistence.listPlants();
    res.json(plants);
  } catch (error) {
    console.error('GET /api/plants failed:', error);
    res.status(500).json({error: 'No se pudieron cargar las plantas.'});
  }
});

app.get('/api/plants/:id', async (req, res) => {
  try {
    const plant = await persistence.getPlant(req.params.id);
    if (!plant) {
      res.status(404).json({error: 'Planta no encontrada.'});
      return;
    }
    res.json(plant);
  } catch (error) {
    console.error('GET /api/plants/:id failed:', error);
    res.status(500).json({error: 'No se pudo cargar la ficha de la planta.'});
  }
});

app.post('/api/plants', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const commonName =
      typeof body['commonName'] === 'string' ? body['commonName'].trim() : '';
    const location =
      typeof body['location'] === 'string' ? body['location'].trim() : '';

    if (!commonName || !location) {
      res.status(400).json({
        error: 'El nombre común y la ubicación son obligatorios.',
      });
      return;
    }

    const lightLevel = LIGHT_LEVELS.includes(body['lightLevel'] as LightLevel)
      ? (body['lightLevel'] as LightLevel)
      : 'Indirecta brillante';

    const humidityPercent = Math.min(
      100,
      Math.max(5, Math.round(Number(body['humidityPercent'] ?? 50))),
    );
    const wateringFrequencyDays = Math.max(
      1,
      Math.round(Number(body['wateringFrequencyDays'] ?? 7)),
    );
    const fertilizingFrequencyDays = Math.max(
      1,
      Math.round(Number(body['fertilizingFrequencyDays'] ?? 30)),
    );

    const substrate = validateSubstrate(body['substrate']) ?? [
      {id: 's1', name: 'Fibra de coco', percentage: 45, color: '#7D5A44'},
      {id: 's2', name: 'Perlita', percentage: 30, color: '#D49B42'},
      {id: 's3', name: 'Corteza de pino', percentage: 15, color: '#C85A3B'},
      {id: 's4', name: 'Humus de lombriz', percentage: 10, color: '#1F5C4D'},
    ];

    const avatarKey = VALID_AVATARS.has(body['avatarKey'] as AvatarKey)
      ? (body['avatarKey'] as AvatarKey)
      : 'monstera';

    const payload: CreatePlantPayload = {
      commonName,
      botanicalName:
        typeof body['botanicalName'] === 'string'
          ? body['botanicalName'].trim() || undefined
          : undefined,
      location,
      roomCategory:
        typeof body['roomCategory'] === 'string' && body['roomCategory'].trim()
          ? body['roomCategory'].trim()
          : 'Salón',
      lightLevel,
      humidityPercent,
      imageUrl: isSafeImageUrl(body['imageUrl']) ? body['imageUrl'] : undefined,
      avatarKey,
      wateringFrequencyDays,
      fertilizingFrequencyDays,
      lastWateredAt:
        typeof body['lastWateredAt'] === 'string' && body['lastWateredAt']
          ? body['lastWateredAt'].slice(0, 10)
          : getTodayIsoDate(),
      lastFertilizedAt:
        typeof body['lastFertilizedAt'] === 'string' && body['lastFertilizedAt']
          ? body['lastFertilizedAt'].slice(0, 10)
          : getTodayIsoDate(),
      substrate,
      notes:
        typeof body['notes'] === 'string'
          ? body['notes'].trim() || undefined
          : undefined,
    };

    const created = await persistence.createPlant(payload);
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /api/plants failed:', error);
    res.status(500).json({error: 'No se pudo registrar la planta.'});
  }
});

app.patch('/api/plants/:id', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const patch: UpdatePlantPayload = {};

    if (typeof body['commonName'] === 'string' && body['commonName'].trim()) {
      patch.commonName = body['commonName'].trim();
    }
    if (typeof body['botanicalName'] === 'string') {
      patch.botanicalName = body['botanicalName'].trim() || undefined;
    }
    if (typeof body['location'] === 'string' && body['location'].trim()) {
      patch.location = body['location'].trim();
    }
    if (typeof body['roomCategory'] === 'string' && body['roomCategory'].trim()) {
      patch.roomCategory = body['roomCategory'].trim();
    }
    if (LIGHT_LEVELS.includes(body['lightLevel'] as LightLevel)) {
      patch.lightLevel = body['lightLevel'] as LightLevel;
    }
    if (body['humidityPercent'] !== undefined) {
      const h = Math.round(Number(body['humidityPercent']));
      if (!Number.isFinite(h) || h < 5 || h > 100) {
        res.status(400).json({error: 'La humedad debe estar entre 5% y 100%.'});
        return;
      }
      patch.humidityPercent = h;
    }
    if (body['wateringFrequencyDays'] !== undefined) {
      const w = Math.round(Number(body['wateringFrequencyDays']));
      if (!Number.isFinite(w) || w < 1) {
        res.status(400).json({error: 'La frecuencia de riego debe ser al menos 1 día.'});
        return;
      }
      patch.wateringFrequencyDays = w;
    }
    if (body['fertilizingFrequencyDays'] !== undefined) {
      const f = Math.round(Number(body['fertilizingFrequencyDays']));
      if (!Number.isFinite(f) || f < 1) {
        res.status(400).json({error: 'La frecuencia de fertilización debe ser al menos 1 día.'});
        return;
      }
      patch.fertilizingFrequencyDays = f;
    }
    if (body['substrate'] !== undefined) {
      const validSub = validateSubstrate(body['substrate']);
      if (!validSub) {
        res.status(400).json({
          error: 'La composición del sustrato debe sumar exactamente el 100%.',
        });
        return;
      }
      patch.substrate = validSub;
    }
    if (body['imageUrl'] === null || body['imageUrl'] === '') {
      patch.imageUrl = undefined;
    } else if (body['imageUrl'] !== undefined) {
      if (!isSafeImageUrl(body['imageUrl'])) {
        res.status(400).json({error: 'Formato de imagen no permitido.'});
        return;
      }
      patch.imageUrl = body['imageUrl'];
    }
    if (VALID_AVATARS.has(body['avatarKey'] as AvatarKey)) {
      patch.avatarKey = body['avatarKey'] as AvatarKey;
    }
    if (typeof body['notes'] === 'string') {
      patch.notes = body['notes'].trim() || undefined;
    }

    const updated = await persistence.updatePlant(req.params.id, patch);
    if (!updated) {
      res.status(404).json({error: 'Planta no encontrada.'});
      return;
    }
    res.json(updated);
  } catch (error) {
    console.error('PATCH /api/plants/:id failed:', error);
    res.status(500).json({error: 'No se pudo actualizar la planta.'});
  }
});

app.delete('/api/plants/:id', async (req, res) => {
  try {
    const deleted = await persistence.deletePlant(req.params.id);
    if (!deleted) {
      res.status(404).json({error: 'Planta no encontrada.'});
      return;
    }
    res.status(204).end();
  } catch (error) {
    console.error('DELETE /api/plants/:id failed:', error);
    res.status(500).json({error: 'No se pudo eliminar la planta.'});
  }
});

app.post('/api/plants/:id/care-logs', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const type = body['type'];
    if (type !== 'watering' && type !== 'fertilizing' && type !== 'medication') {
      res.status(400).json({error: 'Tipo de cuidado inválido.'});
      return;
    }

    const payload: CreateCareLogPayload = {
      type,
      performedAt:
        typeof body['performedAt'] === 'string' && body['performedAt']
          ? body['performedAt'].slice(0, 10)
          : getTodayIsoDate(),
      fertilizerName:
        typeof body['fertilizerName'] === 'string'
          ? body['fertilizerName'].trim() || undefined
          : undefined,
      pestOrIssue:
        typeof body['pestOrIssue'] === 'string'
          ? body['pestOrIssue'].trim() || undefined
          : undefined,
      productName:
        typeof body['productName'] === 'string'
          ? body['productName'].trim() || undefined
          : undefined,
      dosage:
        typeof body['dosage'] === 'string'
          ? body['dosage'].trim() || undefined
          : undefined,
      notes:
        typeof body['notes'] === 'string'
          ? body['notes'].trim() || undefined
          : undefined,
    };

    const updated = await persistence.addCareLog(req.params.id, payload);
    if (!updated) {
      res.status(404).json({error: 'Planta no encontrada.'});
      return;
    }
    res.status(201).json(updated);
  } catch (error) {
    console.error('POST /api/plants/:id/care-logs failed:', error);
    res.status(500).json({error: 'No se pudo registrar el cuidado.'});
  }
});

app.delete('/api/plants/:id/care-logs/:logId', async (req, res) => {
  try {
    const updated = await persistence.deleteCareLog(
      req.params.id,
      req.params.logId,
    );
    if (!updated) {
      res.status(404).json({error: 'Registro no encontrado.'});
      return;
    }
    res.json(updated);
  } catch (error) {
    console.error('DELETE /api/plants/:id/care-logs/:logId failed:', error);
    res.status(500).json({error: 'No se pudo eliminar el registro.'});
  }
});

app.post('/api/calendar/complete', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const plantId = typeof body['plantId'] === 'string' ? body['plantId'] : '';
    const type = body['type'];
    if (!plantId || (type !== 'watering' && type !== 'fertilizing')) {
      res.status(400).json({error: 'Datos de evento inválidos.'});
      return;
    }

    const performedAt =
      typeof body['performedAt'] === 'string' && body['performedAt']
        ? body['performedAt'].slice(0, 10)
        : getTodayIsoDate();

    const updated = await persistence.addCareLog(plantId, {
      type,
      performedAt,
      fertilizerName:
        type === 'fertilizing' ? 'Abono programado (Calendario)' : undefined,
      notes:
        typeof body['notes'] === 'string' && body['notes'].trim()
          ? body['notes'].trim()
          : 'Completado desde el calendario de cuidados',
    });

    if (!updated) {
      res.status(404).json({error: 'Planta no encontrada.'});
      return;
    }

    res.json(updated);
  } catch (error) {
    console.error('POST /api/calendar/complete failed:', error);
    res.status(500).json({error: 'No se pudo completar el evento.'});
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
