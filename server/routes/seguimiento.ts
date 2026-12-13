import { Router } from 'express';
import type { User } from '../auth.ts';
import { currentUser } from '../auth.ts';
import type { Db } from '../db.ts';
import { HttpError } from '../http.ts';
import { attemptLimiter } from './auth.ts';
import {
  trafficPage,
  type DashboardSettings,
  type EmailQuota,
  type OperationsDashboard,
} from '../../src/domain/operations-dashboard.ts';

export function operationsAccess(env: NodeJS.ProcessEnv) {
  // La cuenta de Administrador que autorizó el titular. Un correo vacío desactiva el panel.
  const owner = (env.OPERATIONS_OWNER_EMAIL ?? 'admin@demo.sucreia.local').trim().toLowerCase();
  return (user?: User) => !!owner && user?.role === 'admin' && user.email.toLowerCase() === owner;
}

const dayMs = 86_400_000;
// Colombia conserva UTC−5. Se usa la misma fecha para registro, totales y vencimientos.
const bogotaDay = (daysAgo = 0) =>
  new Date(Date.now() - 5 * 3_600_000 - daysAgo * dayMs).toISOString().slice(0, 10);

export function siteTrafficRoutes(db: Db) {
  const router = Router();
  const limit = attemptLimiter(240);
  let prunedDay = '';
  router.post('/vista', async (req, res) => {
    if (currentUser(res)?.role === 'admin') return res.status(204).end();
    const page = trafficPage(req.body?.page);
    if (!page) throw new HttpError(400, 'Página fuera del seguimiento.');
    limit(req.ip ?? 'sin-ip');
    const day = bogotaDay();
    if (prunedDay !== day) {
      await db.prepare('DELETE FROM site_traffic WHERE day < ?').run(bogotaDay(89));
      prunedDay = day;
    }
    await db
      .prepare(
        `INSERT INTO site_traffic (day, page, views) VALUES (?, ?, 1)
       ON CONFLICT (day, page) DO UPDATE SET views = site_traffic.views + 1`,
      )
      .run(day, page);
    res.status(204).end();
  });
  return router;
}

type StoredSettings = Pick<OperationsDashboard, 'settings' | 'recordedAt'>;
const initial: StoredSettings = {
  settings: {
    sms: { credits: 2049, signaturePending: true },
    hosting: { amount: 58_900, renewal: '2026-12-24' },
    ecommerce: { amount: 15_900, renewal: '2026-12-24' },
  },
  recordedAt: { sms: '2026-12-03', hosting: '2026-12-03', ecommerce: '2026-12-03' },
};
async function loadSettings(db: Db): Promise<StoredSettings> {
  const row = await db
    .prepare('SELECT payload FROM operations_settings WHERE id = 1')
    .get<{ payload: string }>();
  return row ? (JSON.parse(row.payload) as StoredSettings) : initial;
}
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const nonnegative = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}
function subscription(value: unknown, plan: string) {
  const { amount, renewal } = object(value);
  if (!nonnegative(amount) || amount > 100_000_000 || !validDate(renewal))
    throw new HttpError(400, `Revisa el importe en pesos y la fecha de renovación de ${plan}.`);
  return { amount, renewal };
}
function readSettings(value: unknown): DashboardSettings {
  const payload = object(value);
  const { credits, signaturePending } = object(payload.sms);
  if (!nonnegative(credits) || credits > 1_000_000_000 || typeof signaturePending !== 'boolean')
    throw new HttpError(
      400,
      'Escribe el saldo de Onurix en créditos enteros y revisa la firma SMS.',
    );
  return {
    sms: { credits, signaturePending },
    hosting: subscription(payload.hosting, 'Unlimited Web Hosting'),
    ecommerce: subscription(payload.ecommerce, 'Ecommerce Growth'),
  };
}

function cached<T>(load: () => Promise<T>) {
  let until = 0;
  let request: Promise<T> | undefined;
  return () => {
    if (!request || Date.now() >= until) {
      until = Date.now() + 120_000;
      request = load();
    }
    return request;
  };
}
function quota(value: unknown): EmailQuota | null {
  const { used, limit, resets_at: resetsAt } = object(value);
  if (!nonnegative(used) || (limit !== null && !nonnegative(limit))) return null;
  return {
    used,
    limit,
    resetsAt:
      typeof resetsAt === 'string' && Number.isFinite(Date.parse(resetsAt)) ? resetsAt : null,
  };
}

export function operationsRoutes(
  db: Db,
  canView: ReturnType<typeof operationsAccess>,
  env: NodeJS.ProcessEnv,
  doFetch: typeof fetch,
) {
  const router = Router();
  const emailKey = env.RESEND_USAGE_KEY?.trim() || env.RESEND_API_KEY?.trim();
  // Credenciales independientes para consultar la cuenta hija, incluso si el envío usa otra cuenta.
  const smsClient = env.OPERATIONS_ONURIX_CLIENT?.trim();
  const smsKey = env.OPERATIONS_ONURIX_KEY?.trim();
  const smsConfigured = !!smsClient && /^\d+$/.test(smsClient) && !!smsKey;
  const configuredLimit = Number(env.OPERATIONS_DATABASE_LIMIT_MB ?? 500);
  const limitBytes =
    (Number.isFinite(configuredLimit) && configuredLimit > 0 ? configuredLimit : 500) * 1024 ** 2;

  async function providerJson(url: URL | string, headers: Record<string, string> = {}) {
    const response = await doFetch(url, {
      headers: { Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Proveedor no disponible.');
    return object(await response.json());
  }
  const liveSms = cached(async () => {
    if (!smsConfigured) return null;
    try {
      const url = new URL('https://www.onurix.com/api/v1/balance');
      url.search = new URLSearchParams({ client: smsClient!, key: smsKey! }).toString();
      const data = await providerJson(url);
      const payload = object(data.data);
      const raw = data.balance ?? data.credits ?? payload.balance ?? payload.credits;
      const credits = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
      if (data.error || !nonnegative(credits)) return null;
      return { credits, checkedAt: new Date().toISOString() };
    } catch {
      return null;
    }
  });
  const liveEmail = cached(async (): Promise<OperationsDashboard['email']> => {
    if (!emailKey) return { state: 'setup' };
    try {
      const data = await providerJson('https://api.resend.com/usage', {
        Authorization: `Bearer ${emailKey}`,
      });
      const emails = object(data.emails);
      const daily = quota(emails.daily);
      const monthly = quota(emails.monthly);
      if (daily && monthly)
        return { state: 'live', daily, monthly, checkedAt: new Date().toISOString() };
    } catch {
      // Se conservan las cuotas del plan como referencia en pantalla, sin inventar compras o envíos.
    }
    return { state: 'unavailable' };
  });
  const databaseSize = cached(async () => {
    if (db.dialect !== 'postgres') return null;
    try {
      const row = await db
        .prepare('SELECT pg_database_size(current_database()) AS bytes')
        .get<{ bytes: number | string }>();
      const bytes = Number(row?.bytes);
      return nonnegative(bytes) ? bytes : null;
    } catch {
      return null;
    }
  });

  router.get('/acceso', (_req, res) => res.json({ allowed: canView(currentUser(res)) }));
  router.use((_req, res, next) =>
    canView(currentUser(res)) ? next() : next(new HttpError(404, 'Ruta de la API no encontrada.')),
  );
  router.get('/', async (_req, res) => {
    const today = bogotaDay();
    const [stored, traffic, sms, email, usedBytes] = await Promise.all([
      loadSettings(db),
      db
        .prepare(
          'SELECT day, page, views FROM site_traffic WHERE day >= ? AND day <= ? ORDER BY day, page',
        )
        .all<OperationsDashboard['traffic'][number]>(bogotaDay(29), today),
      liveSms(),
      liveEmail(),
      databaseSize(),
    ]);
    const result: OperationsDashboard = {
      ...stored,
      today,
      traffic,
      sms: sms
        ? { state: 'live', ...sms }
        : {
            state: smsConfigured ? 'unavailable' : 'manual',
            credits: stored.settings.sms.credits,
            checkedAt: stored.recordedAt.sms,
          },
      email,
      database: { usedBytes, limitBytes },
    };
    res.json(result);
  });
  router.put('/configuracion', async (req, res) => {
    const settings = readSettings(req.body);
    await db.transaction(async (tx) => {
      const { settings: previous, recordedAt: dates } = await loadSettings(tx);
      const recordedAt = { ...dates };
      for (const key of ['sms', 'hosting', 'ecommerce'] as const) {
        if (JSON.stringify(previous[key]) !== JSON.stringify(settings[key]))
          recordedAt[key] = bogotaDay();
      }
      await tx
        .prepare(
          `INSERT INTO operations_settings (id, payload) VALUES (1, ?)
         ON CONFLICT (id) DO UPDATE SET payload = excluded.payload`,
        )
        .run(JSON.stringify({ settings, recordedAt }));
    });
    res.status(204).end();
  });
  return router;
}
