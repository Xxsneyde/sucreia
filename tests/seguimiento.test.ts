import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.ts';
import { createSession, createUser, SESSION_COOKIE } from '../server/auth.ts';
import { openDb } from '../server/db.ts';
import type { OperationsDashboard } from '../src/domain/operations-dashboard.ts';
import { httpClient } from './http.ts';

test('seguimiento exige al titular, mide tráfico agregado y guarda sus datos manuales', async () => {
  const db = await openDb(':memory:');
  try {
    const ownerEmail = 'titular@ejemplo.co';
    const calls: string[] = [];
    const client = httpClient(
      createApp({
        db,
        operationsEnv: {
          OPERATIONS_OWNER_EMAIL: ownerEmail,
          OPERATIONS_ONURIX_CLIENT: '123',
          OPERATIONS_ONURIX_KEY: 'onurix-prueba',
          RESEND_USAGE_KEY: 'resend-prueba',
        },
        operationsFetch: async (input, options) => {
          const url = new URL(input instanceof Request ? input.url : input);
          calls.push(url.hostname);
          if (url.hostname === 'api.resend.com') {
            assert.equal(url.pathname, '/usage');
            assert.equal(
              new Headers(options?.headers).get('authorization'),
              'Bearer resend-prueba',
            );
            return Response.json({
              emails: {
                daily: { used: 12, limit: 100, resets_at: '2026-12-04T00:00:00Z' },
                monthly: { used: 102, limit: 3000 },
              },
            });
          }
          assert.equal(url.origin, 'https://www.onurix.com');
          assert.equal(url.searchParams.get('client'), '123');
          assert.equal(url.searchParams.get('key'), 'onurix-prueba');
          return Response.json({ data: { credits: '2040' } });
        },
      }),
    );
    async function session(email: string, role: 'admin' | 'cliente') {
      const user = await createUser(db, {
        email,
        role,
        name: 'Pruebas',
        passwordHash: 'sin-ingreso',
      });
      const { token } = await createSession(db, user.id);
      return { Cookie: `${SESSION_COOKIE}=${token}` };
    }
    const owner = await session(ownerEmail, 'admin');
    const other = await session('otro@ejemplo.co', 'admin');
    const buyer = await session('cliente@ejemplo.co', 'cliente');
    const route = '/api/seguimiento';
    const track = '/api/trafico/vista';
    for (const denied of [{}, other, buyer]) {
      assert.equal((await client('GET', route, undefined, denied)).status, 404);
      assert.equal((await client('PUT', route + '/configuracion', {}, denied)).status, 404);
      assert.deepEqual(await (await client('GET', route + '/acceso', undefined, denied)).json(), {
        allowed: false,
      });
    }
    assert.deepEqual(calls, []);
    assert.deepEqual(await (await client('GET', route + '/acceso', undefined, owner)).json(), {
      allowed: true,
    });
    for (const headers of [{}, buyer, owner])
      assert.equal((await client('POST', track, { page: '/buscar/' }, headers)).status, 204);
    assert.equal((await client('POST', track, { page: '/tienda?id=identificador' })).status, 400);

    const summary = await client('GET', route, undefined, owner);
    const data = (await summary.json()) as OperationsDashboard;
    assert.equal(summary.headers.get('cache-control'), 'no-store');
    assert.deepEqual(data.traffic, [{ day: data.today, page: '/buscar', views: 2 }]);
    assert.equal(data.sms.state, 'live');
    assert.equal(data.sms.credits, 2040);
    assert.equal(data.settings.sms.credits, 2049);
    assert.equal(data.settings.hosting.amount, 58_900);
    assert.equal(data.settings.ecommerce.amount, 15_900);
    assert.equal(data.email.state === 'live' ? data.email.monthly.used : null, 102);
    assert.doesNotMatch(JSON.stringify(data), /resend-prueba|onurix-prueba/);
    assert.equal(
      (
        await client(
          'PUT',
          route + '/configuracion',
          {
            ...data.settings,
            hosting: { amount: 58_900, renewal: '2026-02-30' },
          },
          owner,
        )
      ).status,
      400,
    );
    const updated = { ...data.settings, sms: { credits: 333, signaturePending: false } };
    assert.equal((await client('PUT', route + '/configuracion', updated, owner)).status, 204);
    const persisted = (await (
      await client('GET', route, undefined, owner)
    ).json()) as OperationsDashboard;
    assert.deepEqual(persisted.settings, updated);
    assert.equal(calls.length, 2, 'las consultas de proveedor se reutilizan');
  } finally {
    await db.close();
  }
});
