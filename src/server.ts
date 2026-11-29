import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express, {NextFunction, Request, Response} from 'express';
import {join} from 'node:path';
import {AuthUser} from './app/domain/models/auth.model';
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
import {
  createPlantPersistence,
  PlantAuthContext,
} from './server/plant-persistence';
import {
  getSupabaseAuthConfig,
  SupabaseAuthClient,
} from './server/supabase-auth';

const browserDistFolder = join(import.meta.dirname, '../browser');

const allowedHosts = [
  'localhost',
  '127.0.0.1',
  '*.vercel.app',
  process.env['VERCEL_URL'],
  process.env['VERCEL_BRANCH_URL'],
  process.env['VERCEL_PROJECT_PRODUCTION_URL'],
].filter((h): h is string => Boolean(h && h.trim()));

if (process.env['APP_URL'] && process.env['APP_URL'] !== 'MY_APP_URL') {
  try {
    allowedHosts.push(new URL(process.env['APP_URL']).hostname);
  } catch {
    // ignore invalid APP_URL
  }
}

const app = express();
const angularApp = new AngularNodeAppEngine({allowedHosts});

app.use(express.json({limit: '4mb'}));

interface AuthenticatedRequest extends Request {
  authContext?: PlantAuthContext;
  authUser?: AuthUser;
}

function getAuthServices(): {
  authClient: SupabaseAuthClient;
  persistence: NonNullable<ReturnType<typeof createPlantPersistence>>;
} | null {
  const cfg = getSupabaseAuthConfig();
  const persistence = createPlantPersistence();
  if (!cfg || !persistence) return null;
  return {
    authClient: new SupabaseAuthClient(cfg),
    persistence,
  };
}

function isAllowedOriginUrl(rawOrigin: unknown): string | null {
  if (typeof rawOrigin !== 'string' || !rawOrigin.trim()) return null;
  try {
    const parsed = new URL(rawOrigin.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    const appUrlHost = (() => {
      const appUrl = process.env['APP_URL'];
      if (!appUrl || appUrl === 'MY_APP_URL') return null;
      try {
        return new URL(appUrl).hostname.toLowerCase();
      } catch {
        return null;
      }
    })();

    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.vercel.app') ||
      (appUrlHost && host === appUrlHost)
    ) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

function resolveCallbackUrl(reqOriginParam?: unknown): string {
  const safeClientOrigin = isAllowedOriginUrl(reqOriginParam);
  if (safeClientOrigin) {
    return `${safeClientOrigin}/auth/callback`;
  }

  const appUrl = process.env['APP_URL']?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      return `${new URL(appUrl).origin}/auth/callback`;
    } catch {
      // fall through
    }
  }

  const vercelHost =
    process.env['VERCEL_PROJECT_PRODUCTION_URL']?.trim() ||
    process.env['VERCEL_URL']?.trim();
  if (vercelHost) {
    return `https://${vercelHost}/auth/callback`;
  }

  return 'http://localhost:3000/auth/callback';
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const services = getAuthServices();
  if (!services) {
    res.status(503).json({
      error:
        'Supabase no está configurado en el servidor. Añade SUPABASE_URL y SUPABASE_ANON_KEY.',
    });
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Debes iniciar sesión para acceder a tus plantas.',
    });
    return;
  }

  const user = await services.authClient.verifyAccessToken(token);
  if (!user) {
    res.status(401).json({
      error: 'Tu sesión no es válida o ha expirado. Inicia sesión de nuevo.',
    });
    return;
  }

  req.authUser = user;
  req.authContext = {userId: user.id, accessToken: token};
  next();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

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
// OAuth Popup Callback (aislado del SSR completo para compatibilidad en iframe)
// =============================================================================

app.get(['/auth/callback', '/auth/callback/'], (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(`<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>Conectando con Mimo...</title>
  </head>
  <body style="font-family: system-ui, -apple-system, sans-serif; background: #060808; color: #F1EFEA; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center;">
    <div style="max-width: 420px;">
      <p id="status" style="font-size: 15px; line-height: 1.5; margin: 0;">Completando inicio de sesión con Google...</p>
    </div>
    <script>
      (function () {
        var statusEl = document.getElementById('status');
        var params = new URLSearchParams(window.location.search);
        var hash = window.location.hash || '';
        var hashParams = new URLSearchParams(hash.replace(/^#/, ''));
        var code = params.get('code');
        var err = params.get('error_description') || params.get('error') || hashParams.get('error_description') || hashParams.get('error');

        var payload = { type: 'MIMO_SUPABASE_OAUTH', code: code, hash: hash, error: err };
        var sent = false;

        if (window.opener && !window.opener.closed) {
          try {
            window.opener.postMessage(payload, '*');
            sent = true;
          } catch (e) {
            // Fall through if opener communication failed
          }
        }

        if (!sent && code) {
          try {
            if (typeof BroadcastChannel !== 'undefined') {
              var bc = new BroadcastChannel('mimo_oauth_channel');
              bc.postMessage(payload);
              bc.close();
              sent = true;
            }
          } catch (e) {
            // Ignore BroadcastChannel errors in restricted contexts
          }
        }

        if (sent) {
          statusEl.textContent = err
            ? 'Error de acceso: ' + err + '. Puedes cerrar esta ventana.'
            : 'Sesión iniciada. Cerrando ventana...';
          setTimeout(function () { window.close(); }, 180);
          return;
        }

        if (err) {
          statusEl.textContent = 'No se pudo completar la verificación: ' + err;
          return;
        }

        if (hash && hash.indexOf('access_token=') !== -1) {
          window.location.replace('/login' + hash);
          return;
        }

        statusEl.textContent = 'No se pudo conectar con la ventana principal de Mimo. Cierra esta ventana e inténtalo de nuevo permitiendo ventanas emergentes.';
      })();
    </script>
  </body>
</html>`);
});

// =============================================================================
// REST API: Autenticación Supabase (Correo/Contraseña y Google OAuth)
// =============================================================================

app.get('/api/auth/status', (req, res) => {
  const cfg = getSupabaseAuthConfig();
  res.json({
    configured: Boolean(cfg),
    callbackUrl: resolveCallbackUrl(req.query['origin']),
    supabaseCallbackUrl: cfg ? `${cfg.url}/auth/v1/callback` : undefined,
  });
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const services = getAuthServices();
    if (!services) {
      res.status(503).json({
        error:
          'Falta configurar SUPABASE_URL y SUPABASE_ANON_KEY en el servidor.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const email =
      typeof body['email'] === 'string' ? body['email'].trim().toLowerCase() : '';
    const password =
      typeof body['password'] === 'string' ? body['password'] : '';

    if (!isValidEmail(email) || !password || password.length > 256) {
      res.status(400).json({
        error: 'Introduce un correo electrónico válido y tu contraseña.',
      });
      return;
    }

    const result = await services.authClient.signInWithPassword(email, password);
    if (!result.session) {
      res.status(result.status).json({
        error: result.error,
        needsEmailConfirmation: result.needsEmailConfirmation ?? false,
      });
      return;
    }

    res.json(result.session);
  } catch (error) {
    console.error('POST /api/auth/login failed:', error);
    res.status(500).json({error: 'No se pudo iniciar sesión.'});
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const services = getAuthServices();
    if (!services) {
      res.status(503).json({
        error:
          'Falta configurar SUPABASE_URL y SUPABASE_ANON_KEY en el servidor.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const email =
      typeof body['email'] === 'string' ? body['email'].trim().toLowerCase() : '';
    const password =
      typeof body['password'] === 'string' ? body['password'] : '';
    const name =
      typeof body['name'] === 'string' ? body['name'].trim().slice(0, 80) : '';
    const emailRedirectTo = resolveCallbackUrl(
      body['origin'] ?? req.headers['origin'],
    );

    if (!isValidEmail(email)) {
      res.status(400).json({error: 'Introduce un correo electrónico válido.'});
      return;
    }
    if (password.length < 6 || password.length > 256) {
      res.status(400).json({
        error: 'La contraseña debe tener entre 6 y 256 caracteres.',
      });
      return;
    }

    const result = await services.authClient.signUpWithPassword(
      email,
      password,
      name || undefined,
      emailRedirectTo,
    );

    if (result.error) {
      res.status(result.status).json({
        error: result.error,
        needsEmailConfirmation: result.needsEmailConfirmation ?? false,
      });
      return;
    }

    if (result.needsEmailConfirmation) {
      res.status(201).json({
        needsEmailConfirmation: true,
        message: result.message,
      });
      return;
    }

    res.status(201).json(result.session);
  } catch (error) {
    console.error('POST /api/auth/register failed:', error);
    res.status(500).json({error: 'No se pudo crear la cuenta.'});
  }
});

app.post('/api/auth/resend', async (req, res) => {
  try {
    const services = getAuthServices();
    if (!services) {
      res.status(503).json({
        error:
          'Falta configurar SUPABASE_URL y SUPABASE_ANON_KEY en el servidor.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const email =
      typeof body['email'] === 'string' ? body['email'].trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      res.status(400).json({error: 'Introduce un correo electrónico válido.'});
      return;
    }

    const emailRedirectTo = resolveCallbackUrl(
      body['origin'] ?? req.headers['origin'],
    );
    const result = await services.authClient.resendSignupConfirmation(
      email,
      emailRedirectTo,
    );

    if (result.error) {
      res.status(result.status).json({error: result.error});
      return;
    }

    res.json({message: result.message});
  } catch (error) {
    console.error('POST /api/auth/resend failed:', error);
    res.status(500).json({error: 'No se pudo reenviar el correo.'});
  }
});

app.post('/api/auth/refresh', async (req, res) => {
  try {
    const services = getAuthServices();
    if (!services) {
      res.status(503).json({error: 'Supabase no configurado.'});
      return;
    }

    const body = req.body as Record<string, unknown>;
    const refreshToken =
      typeof body['refreshToken'] === 'string' ? body['refreshToken'].trim() : '';
    if (!refreshToken) {
      res.status(400).json({error: 'Falta el token de renovación.'});
      return;
    }

    const result = await services.authClient.refreshSession(refreshToken);
    if (!result.session) {
      res.status(result.status).json({error: result.error});
      return;
    }

    res.json(result.session);
  } catch (error) {
    console.error('POST /api/auth/refresh failed:', error);
    res.status(401).json({error: 'No se pudo renovar la sesión.'});
  }
});

app.get('/api/auth/google/url', (req, res) => {
  const services = getAuthServices();
  if (!services) {
    res.status(503).json({
      error:
        'Falta configurar SUPABASE_URL y SUPABASE_ANON_KEY en el servidor.',
    });
    return;
  }

  const callbackUrl = resolveCallbackUrl(req.query['origin']);
  const oauth = services.authClient.buildGoogleOAuthUrl(callbackUrl);
  res.json(oauth);
});

app.post('/api/auth/google/exchange', async (req, res) => {
  try {
    const services = getAuthServices();
    if (!services) {
      res.status(503).json({error: 'Supabase no configurado.'});
      return;
    }

    const body = req.body as Record<string, unknown>;
    const code = typeof body['code'] === 'string' ? body['code'].trim() : '';
    const codeVerifier =
      typeof body['codeVerifier'] === 'string' ? body['codeVerifier'].trim() : '';

    if (!code || !codeVerifier) {
      res.status(400).json({error: 'Código de autorización incompleto.'});
      return;
    }

    const result = await services.authClient.exchangeGoogleCode(
      code,
      codeVerifier,
    );
    if (!result.session) {
      res.status(result.status).json({error: result.error});
      return;
    }

    res.json(result.session);
  } catch (error) {
    console.error('POST /api/auth/google/exchange failed:', error);
    res.status(500).json({error: 'Error al validar el acceso con Google.'});
  }
});

app.post('/api/auth/session', async (req, res) => {
  try {
    const services = getAuthServices();
    if (!services) {
      res.status(503).json({error: 'Supabase no configurado.'});
      return;
    }

    const body = req.body as Record<string, unknown>;
    const accessToken =
      typeof body['accessToken'] === 'string' ? body['accessToken'].trim() : '';
    const refreshToken =
      typeof body['refreshToken'] === 'string' ? body['refreshToken'].trim() : '';
    const expiresIn = Number(body['expiresIn'] ?? 3600);

    if (!accessToken) {
      res.status(400).json({error: 'Token de sesión requerido.'});
      return;
    }

    const user = await services.authClient.verifyAccessToken(accessToken);
    if (!user) {
      res.status(401).json({error: 'El token de sesión no es válido.'});
      return;
    }

    res.json({
      accessToken,
      refreshToken,
      expiresIn: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600,
      user,
    });
  } catch (error) {
    console.error('POST /api/auth/session failed:', error);
    res.status(500).json({error: 'No se pudo validar la sesión.'});
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({user: req.authUser});
});

app.post('/api/auth/logout', async (req, res) => {
  const services = getAuthServices();
  const token = extractBearerToken(req);
  if (services && token) {
    await services.authClient.signOut(token);
  }
  res.status(204).end();
});

// =============================================================================
// REST API PROTEGIDA: Plantas, Sustratos, Bitácora y Calendario (por usuario)
// =============================================================================

app.get('/api/plants', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const services = getAuthServices();
    if (!services || !req.authContext) {
      res.status(401).json({error: 'No autorizado.'});
      return;
    }
    const plants = await services.persistence.listPlants(req.authContext);
    res.json(plants);
  } catch (error) {
    console.error('GET /api/plants failed:', error);
    res.status(500).json({error: 'No se pudieron cargar tus plantas.'});
  }
});

app.get('/api/plants/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const services = getAuthServices();
    const id = String(req.params['id'] ?? '');
    if (!services || !req.authContext) {
      res.status(401).json({error: 'No autorizado.'});
      return;
    }
    if (!isValidUuid(id)) {
      res.status(404).json({error: 'Planta no encontrada.'});
      return;
    }
    const plant = await services.persistence.getPlant(id, req.authContext);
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

app.post('/api/plants', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const services = getAuthServices();
    if (!services || !req.authContext) {
      res.status(401).json({error: 'No autorizado.'});
      return;
    }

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

    const created = await services.persistence.createPlant(
      payload,
      req.authContext,
    );
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /api/plants failed:', error);
    res.status(500).json({error: 'No se pudo registrar la planta.'});
  }
});

app.patch('/api/plants/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const services = getAuthServices();
    const id = String(req.params['id'] ?? '');
    if (!services || !req.authContext) {
      res.status(401).json({error: 'No autorizado.'});
      return;
    }
    if (!isValidUuid(id)) {
      res.status(404).json({error: 'Planta no encontrada.'});
      return;
    }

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

    const updated = await services.persistence.updatePlant(
      id,
      patch,
      req.authContext,
    );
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

app.delete('/api/plants/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const services = getAuthServices();
    const id = String(req.params['id'] ?? '');
    if (!services || !req.authContext) {
      res.status(401).json({error: 'No autorizado.'});
      return;
    }
    if (!isValidUuid(id)) {
      res.status(404).json({error: 'Planta no encontrada.'});
      return;
    }
    const deleted = await services.persistence.deletePlant(id, req.authContext);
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

app.post(
  '/api/plants/:id/care-logs',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const services = getAuthServices();
      const id = String(req.params['id'] ?? '');
      if (!services || !req.authContext) {
        res.status(401).json({error: 'No autorizado.'});
        return;
      }
      if (!isValidUuid(id)) {
        res.status(404).json({error: 'Planta no encontrada.'});
        return;
      }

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

      const updated = await services.persistence.addCareLog(
        id,
        payload,
        req.authContext,
      );
      if (!updated) {
        res.status(404).json({error: 'Planta no encontrada.'});
        return;
      }
      res.status(201).json(updated);
    } catch (error) {
      console.error('POST /api/plants/:id/care-logs failed:', error);
      res.status(500).json({error: 'No se pudo registrar el cuidado.'});
    }
  },
);

app.delete(
  '/api/plants/:id/care-logs/:logId',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const services = getAuthServices();
      const id = String(req.params['id'] ?? '');
      const logId = String(req.params['logId'] ?? '');
      if (!services || !req.authContext) {
        res.status(401).json({error: 'No autorizado.'});
        return;
      }
      if (!isValidUuid(id) || !isValidUuid(logId)) {
        res.status(404).json({error: 'Registro no encontrado.'});
        return;
      }

      const updated = await services.persistence.deleteCareLog(
        id,
        logId,
        req.authContext,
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
  },
);

app.post(
  '/api/calendar/complete',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const services = getAuthServices();
      if (!services || !req.authContext) {
        res.status(401).json({error: 'No autorizado.'});
        return;
      }

      const body = req.body as Record<string, unknown>;
      const plantId = typeof body['plantId'] === 'string' ? body['plantId'] : '';
      const type = body['type'];
      if (
        !isValidUuid(plantId) ||
        (type !== 'watering' && type !== 'fertilizing')
      ) {
        res.status(400).json({error: 'Datos de evento inválidos.'});
        return;
      }

      const performedAt =
        typeof body['performedAt'] === 'string' && body['performedAt']
          ? body['performedAt'].slice(0, 10)
          : getTodayIsoDate();

      const updated = await services.persistence.addCareLog(
        plantId,
        {
          type,
          performedAt,
          fertilizerName:
            type === 'fertilizing' ? 'Abono programado (Calendario)' : undefined,
          notes:
            typeof body['notes'] === 'string' && body['notes'].trim()
              ? body['notes'].trim()
              : 'Completado desde el calendario de cuidados',
        },
        req.authContext,
      );

      if (!updated) {
        res.status(404).json({error: 'Planta no encontrada.'});
        return;
      }

      res.json(updated);
    } catch (error) {
      console.error('POST /api/calendar/complete failed:', error);
      res.status(500).json({error: 'No se pudo completar el evento.'});
    }
  },
);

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
