<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChartNoAxesColumn,
  Database,
  LockKeyhole,
  Mail,
  MessageSquare,
  Pencil,
  RefreshCw,
  Server,
} from '@lucide/vue';
import { api } from '@/lib/api';
import {
  trafficPages,
  type DashboardSettings,
  type EmailQuota,
  type OperationsDashboard,
} from '@/domain/operations-dashboard';

const dashboard = ref<OperationsDashboard | null>(null);
const days = ref<7 | 30>(30);
const loading = ref(false);
const loadError = ref('');
const edit = ref<DashboardSettings | null>(null);
const saving = ref(false);
const saveError = ref('');
const saved = ref('');
const number = new Intl.NumberFormat('es-CO');
const decimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const dayMs = 86_400_000;
const dateFormat = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const instantFormat = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});
const date = (value: string) => dateFormat.format(new Date(value + 'T00:00:00Z'));
const timestamp = (value: string) =>
  value.length === 10 ? date(value) : instantFormat.format(new Date(value));
const mb = (bytes: number) => decimal.format(bytes / 1024 ** 2);
const ratio = (used: number, limit: number) => Math.max(0, Math.min(100, (used / limit) * 100));
const plans = [
  { key: 'hosting', name: 'Unlimited Web Hosting', description: 'Alojamiento de sucreia.site' },
  { key: 'ecommerce', name: 'Ecommerce Growth', description: 'Suscripción adicional de Hostinger' },
] as const;

async function load() {
  if (loading.value) return;
  loadError.value = '';
  loading.value = true;
  try {
    dashboard.value = await api<OperationsDashboard>('GET', '/seguimiento');
  } catch (error) {
    loadError.value = (error as Error).message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const series = computed(() => {
  if (!dashboard.value) return [];
  const today = Date.parse(dashboard.value.today + 'T00:00:00Z');
  const totals = new Map<string, number>();
  for (const row of dashboard.value.traffic)
    totals.set(row.day, (totals.get(row.day) ?? 0) + row.views);
  return Array.from({ length: days.value }, (_, i) => {
    const day = new Date(today - (days.value - 1 - i) * dayMs).toISOString().slice(0, 10);
    return { day, views: totals.get(day) ?? 0 };
  });
});
const views = computed(() => series.value.reduce((sum, row) => sum + row.views, 0));
const peak = computed(() => Math.max(1, ...series.value.map((row) => row.views)));
const chartLabel = computed(() =>
  series.value.map(({ day, views }) => `${date(day)}: ${number.format(views)} vistas`).join('. '),
);
const popular = computed(() => {
  const first = series.value[0]?.day;
  const counts = new Map<string, number>();
  for (const row of dashboard.value?.traffic ?? []) {
    if (!first || row.day < first) continue;
    const label = trafficPages[row.page];
    counts.set(label, (counts.get(label) ?? 0) + row.views);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
});
function daysUntil(renewal: string) {
  return (
    (Date.parse(renewal + 'T00:00:00Z') - Date.parse(dashboard.value!.today + 'T00:00:00Z')) / dayMs
  );
}
function renewalText(renewal: string) {
  const remaining = daysUntil(renewal);
  if (remaining < 0) return 'Verifica el cobro y actualiza la fecha';
  if (remaining === 0) return 'Cobro previsto hoy';
  return remaining === 1 ? 'Cobro previsto mañana' : `Faltan ${remaining} días`;
}
const alerts = computed(() => {
  const data = dashboard.value;
  if (!data) return [];
  const list: { id: string; title: string; description: string }[] = [];
  if (data.settings.sms.signaturePending)
    list.push({
      id: 'seguimiento-onurix',
      title: 'Firma SMS pendiente de aprobación',
      description: 'Revisa en Onurix el estado de la firma de la cuenta hija.',
    });
  if (data.sms.state === 'live' && data.sms.credits < 200)
    list.push({
      id: 'seguimiento-onurix',
      title: 'Saldo bajo en Onurix',
      description: `Quedan ${number.format(data.sms.credits)} créditos para SMS.`,
    });
  if (
    data.email.state === 'live' &&
    [data.email.daily, data.email.monthly].some(
      ({ used, limit }) => limit !== null && limit > 0 && ratio(used, limit) >= 80,
    )
  )
    list.push({
      id: 'seguimiento-resend',
      title: 'Resend cerca de su límite',
      description: 'Revisa el cupo diario y mensual de correos.',
    });
  if (
    data.database.usedBytes !== null &&
    ratio(data.database.usedBytes, data.database.limitBytes) >= 80
  )
    list.push({
      id: 'seguimiento-supabase',
      title: 'La base supera el 80 % de su cuota',
      description: 'Revisa el espacio disponible en Supabase.',
    });
  for (const plan of plans) {
    const renewal = data.settings[plan.key].renewal;
    if (daysUntil(renewal) <= 15)
      list.push({
        id: `seguimiento-${plan.key}`,
        title: `Renovación de ${plan.name}`,
        description: renewalText(renewal),
      });
  }
  return list;
});
function quotaRemaining(item: EmailQuota) {
  return item.limit === null
    ? 'Sin límite'
    : `${number.format(Math.max(0, item.limit - item.used))} disponibles`;
}
function startEdit() {
  if (!dashboard.value) return;
  edit.value = {
    sms: { ...dashboard.value.settings.sms },
    hosting: { ...dashboard.value.settings.hosting },
    ecommerce: { ...dashboard.value.settings.ecommerce },
  };
  saved.value = saveError.value = '';
}
async function save() {
  if (!edit.value || saving.value) return;
  saving.value = true;
  saveError.value = '';
  try {
    await api('PUT', '/seguimiento/configuracion', edit.value);
    edit.value = null;
    saved.value = 'Seguimiento actualizado.';
    await load();
  } catch (error) {
    saveError.value = (error as Error).message;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="op">
    <NuxtLink to="/perfil" class="op-back"
      ><ArrowLeft :size="16" aria-hidden="true" /> Mi cuenta</NuxtLink
    >
    <header class="op-hero">
      <div>
        <span class="op-private"><LockKeyhole :size="14" aria-hidden="true" /> Acceso privado</span>
        <h1>Seguimiento operativo</h1>
        <p>Tráfico, consumo y renovaciones de sucreia.site.</p>
      </div>
      <button
        type="button"
        class="sx-btn sx-btn--outline"
        :disabled="loading || saving"
        @click="load"
      >
        <RefreshCw :size="16" aria-hidden="true" /> Actualizar
      </button>
    </header>
    <p v-if="loadError" role="alert" class="field-error">{{ loadError }}</p>
    <p v-else-if="loading && !dashboard" role="status" class="loader">Consultando seguimiento…</p>
    <p v-if="saved" role="status" class="op-saved">{{ saved }}</p>

    <template v-if="dashboard">
      <div class="op-primary">
        <section class="op-card op-traffic" aria-labelledby="op-traffic-title">
          <header class="op-row">
            <h2 id="op-traffic-title">
              <ChartNoAxesColumn :size="19" aria-hidden="true" /> Tráfico del sitio
            </h2>
            <div class="op-segments" role="group" aria-label="Periodo del tráfico">
              <button
                v-for="period in [7, 30] as const"
                :key="period"
                type="button"
                :aria-pressed="days === period"
                @click="days = period"
              >
                {{ period }} días
              </button>
            </div>
          </header>
          <p class="op-number" aria-live="polite">
            <strong>{{ number.format(views) }}</strong> vistas de página
          </p>
          <template v-if="views">
            <div class="op-chart" role="img" :aria-label="chartLabel">
              <span
                v-for="row in series"
                :key="row.day"
                class="op-bar"
                :style="{ height: `${(row.views / peak) * 100}%` }"
                :title="`${date(row.day)} · ${number.format(row.views)} vistas`"
                aria-hidden="true"
              />
            </div>
            <div class="op-chart-labels">
              <span>{{ date(series[0]!.day) }}</span
              ><span>{{ date(dashboard.today) }}</span>
            </div>
            <dl class="op-popular" aria-label="Páginas más vistas">
              <div v-for="[label, count] in popular" :key="label">
                <dt>{{ label }}</dt>
                <dd>{{ number.format(count) }}</dd>
              </div>
            </dl>
          </template>
          <p v-else class="op-empty">Aún no hay vistas registradas para este periodo.</p>
          <p class="op-note">
            Conteo de páginas seleccionadas desde la activación del panel. Excluye sesiones de
            administración.
          </p>
        </section>

        <section class="op-card op-attention" aria-labelledby="op-alerts-title">
          <header class="op-row">
            <h2 id="op-alerts-title"><Bell :size="18" aria-hidden="true" /> Requiere atención</h2>
            <span class="op-count">{{ alerts.length }}</span>
          </header>
          <ul v-if="alerts.length">
            <li v-for="alert in alerts" :key="alert.title">
              <a :href="`#${alert.id}`">
                <span
                  ><strong>{{ alert.title }}</strong
                  ><small>{{ alert.description }}</small></span
                >
                <ArrowUpRight :size="15" aria-hidden="true" />
              </a>
            </li>
          </ul>
          <p v-else class="op-empty">No hay avisos pendientes.</p>
        </section>
      </div>

      <section class="op-services" aria-labelledby="op-services-title">
        <header class="op-row"><h2 id="op-services-title">Servicios y cuotas</h2></header>
        <div class="op-grid">
          <article id="seguimiento-onurix" class="op-card op-service">
            <header>
              <span class="op-icon op-orange"><MessageSquare :size="18" aria-hidden="true" /></span>
              <div>
                <h3>Onurix</h3>
                <p>Cuenta hija · Verificación por SMS</p>
              </div>
            </header>
            <p class="op-number">
              <strong>{{ number.format(dashboard.sms.credits) }}</strong> créditos
            </p>
            <p v-if="dashboard.sms.state === 'live'">Saldo consultado en Onurix</p>
            <p v-else>Último saldo registrado manualmente</p>
            <p v-if="dashboard.sms.state === 'unavailable'" class="op-warning">
              Onurix no devolvió un saldo verificable.
            </p>
            <p v-if="dashboard.settings.sms.signaturePending" class="op-warning">
              Firma SMS pendiente
            </p>
            <footer>{{ timestamp(dashboard.sms.checkedAt) }}</footer>
          </article>

          <article id="seguimiento-resend" class="op-card op-service">
            <header>
              <span class="op-icon op-blue"><Mail :size="18" aria-hidden="true" /></span>
              <div>
                <h3>Resend</h3>
                <p>Confirmación y recuperación de cuenta</p>
              </div>
            </header>
            <template v-if="dashboard.email.state === 'live'">
              <div
                v-for="entry in [
                  { label: 'Hoy', quota: dashboard.email.daily },
                  { label: 'Este mes', quota: dashboard.email.monthly },
                ]"
                :key="entry.label"
                class="op-quota"
              >
                <p>
                  <strong>{{ entry.label }}</strong> {{ quotaRemaining(entry.quota) }}
                </p>
                <progress
                  v-if="entry.quota.limit"
                  :value="Math.min(entry.quota.used, entry.quota.limit)"
                  :max="entry.quota.limit"
                  :aria-label="`Uso de Resend · ${entry.label}`"
                />
                <small v-if="entry.quota.resetsAt"
                  >Reinicia {{ timestamp(entry.quota.resetsAt) }}</small
                >
              </div>
              <footer>Última consulta · {{ timestamp(dashboard.email.checkedAt) }}</footer>
            </template>
            <template v-else>
              <p class="op-number"><strong>3.000</strong> correos al mes</p>
              <p>Plan gratuito · hasta 100 al día</p>
              <footer>
                {{
                  dashboard.email.state === 'setup'
                    ? 'Consulta de uso pendiente de configurar'
                    : 'Uso no disponible. La API requiere una clave de acceso completo.'
                }}
              </footer>
            </template>
          </article>

          <article id="seguimiento-supabase" class="op-card op-service">
            <header>
              <span class="op-icon op-green"><Database :size="18" aria-hidden="true" /></span>
              <div>
                <h3>Supabase</h3>
                <p>Cuentas, negocios, fotos y documentos</p>
              </div>
            </header>
            <template v-if="dashboard.database.usedBytes !== null">
              <p class="op-number">
                <strong>{{ mb(dashboard.database.usedBytes) }}</strong> MB usados
              </p>
              <progress
                :value="Math.min(dashboard.database.usedBytes, dashboard.database.limitBytes)"
                :max="dashboard.database.limitBytes"
                aria-label="Espacio ocupado en la base"
              />
              <p>
                {{ mb(Math.max(0, dashboard.database.limitBytes - dashboard.database.usedBytes)) }}
                MB libres
              </p>
            </template>
            <p v-else class="op-warning">El tamaño de PostgreSQL no está disponible.</p>
            <footer>Cuota de referencia · {{ mb(dashboard.database.limitBytes) }} MB</footer>
          </article>
        </div>
      </section>

      <section aria-labelledby="op-hostinger-title" class="op-card op-hostinger">
        <header class="op-row">
          <h2 id="op-hostinger-title">
            <Server :size="18" aria-hidden="true" /> Renovaciones en Hostinger
          </h2>
          <a
            href="https://hpanel.hostinger.com/billing/subscriptions"
            target="_blank"
            rel="noopener noreferrer"
            class="op-link"
            >Ver facturación <ArrowUpRight :size="15" aria-hidden="true"
          /></a>
        </header>
        <div
          v-for="plan in plans"
          :id="`seguimiento-${plan.key}`"
          :key="plan.key"
          class="op-subscription"
        >
          <div>
            <h3>{{ plan.name }}</h3>
            <p>{{ plan.description }}</p>
          </div>
          <div>
            <strong>{{ number.format(dashboard.settings[plan.key].amount) }} COP</strong>
            <p>Importe de renovación</p>
          </div>
          <div>
            <strong
              ><CalendarDays :size="15" aria-hidden="true" />
              {{ date(dashboard.settings[plan.key].renewal) }}</strong
            >
            <p>{{ renewalText(dashboard.settings[plan.key].renewal) }}</p>
          </div>
        </div>
        <p class="op-note">
          Importes y fechas registrados manualmente. Actualízalos después de renovar.
        </p>
        <button
          v-if="!edit"
          type="button"
          class="sx-btn sx-btn--outline sx-btn--sm"
          :disabled="loading"
          @click="startEdit"
        >
          <Pencil :size="15" aria-hidden="true" /> Editar saldos y renovaciones
        </button>
        <form v-else class="op-editor form-stack" @submit.prevent="save">
          <fieldset>
            <legend>Onurix</legend>
            <label
              >Saldo manual de créditos
              <input
                v-model.number="edit.sms.credits"
                type="number"
                required
                min="0"
                max="1000000000"
                step="1"
            /></label>
            <label class="op-check"
              ><input v-model="edit.sms.signaturePending" type="checkbox" /> La firma SMS sigue
              pendiente</label
            >
          </fieldset>
          <fieldset v-for="plan in plans" :key="plan.key">
            <legend>{{ plan.name }}</legend>
            <label
              >Importe (COP)
              <input
                v-model.number="edit[plan.key].amount"
                type="number"
                required
                min="0"
                max="100000000"
                step="1"
            /></label>
            <label
              >Próxima renovación
              <input
                v-model="edit[plan.key].renewal"
                type="date"
                required
                min="2000-01-01"
                max="2099-12-31"
            /></label>
          </fieldset>
          <p v-if="saveError" class="field-error" role="alert">{{ saveError }}</p>
          <div class="op-row op-actions">
            <button type="submit" class="sx-btn sx-btn--sm" :disabled="saving">
              {{ saving ? 'Guardando…' : 'Guardar' }}
            </button>
            <button
              type="button"
              class="sx-btn sx-btn--ghost sx-btn--sm"
              :disabled="saving"
              @click="edit = null"
            >
              Cancelar
            </button>
          </div>
        </form>
      </section>
    </template>
  </div>
</template>

<style scoped>
.op {
  display: grid;
  gap: 18px;
  max-width: 1200px;
  margin-inline: auto;
  padding-block: 14px 32px;
}
.op :is(h1, h2, h3, p, dl, ul, dd) {
  margin: 0;
}
.op-back,
.op-private,
.op-link,
.op-subscription strong,
.op-row h2 {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.op-back,
.op-link {
  width: fit-content;
  color: var(--navy-700);
  font-weight: 600;
}
.op-back:hover,
.op-link:hover {
  text-decoration: underline;
}
.op-hero {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: clamp(20px, 4vw, 36px);
  border-radius: 20px;
  background:
    radial-gradient(ellipse at top right, #d8f9e4, transparent 62%),
    linear-gradient(120deg, #fff, #f2f7ff);
  border: 1px solid var(--line);
  box-shadow: var(--shadow);
}
.op-hero h1 {
  font-size: clamp(26px, 4vw, 38px);
  margin: 7px 0 4px;
}
.op-hero p,
.op-note,
.op-empty {
  color: var(--muted);
}
.op-private {
  font-size: 12px;
  font-weight: 650;
  padding: 4px 10px;
  border-radius: 999px;
  color: #155e38;
  background: #def7e8;
}
.op-primary,
.op-grid {
  display: grid;
  gap: 14px;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
}
.op-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.op-card {
  min-width: 0;
  padding: clamp(14px, 2.3vw, 22px);
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 16px;
  box-shadow: var(--shadow);
}
.op-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.op-row h2 svg {
  color: var(--blue);
  flex: none;
}
.op-number {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 7px;
  color: var(--muted);
}
.op-number strong {
  color: var(--ink);
  font-size: clamp(24px, 3vw, 34px);
  letter-spacing: -0.045em;
  font-variant-numeric: tabular-nums;
}
.op-traffic,
.op-attention,
.op-service,
.op-hostinger {
  display: grid;
  align-content: start;
  gap: 10px;
}
.op-segments {
  display: flex;
  gap: 3px;
  border-radius: 9px;
  padding: 3px;
  background: var(--bg);
}
.op-segments button {
  color: var(--text);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  min-height: 34px;
  padding: 4px 9px;
}
.op-segments button[aria-pressed='true'] {
  color: var(--navy-700);
  background: #fff;
  border-color: var(--line);
}
.op-chart {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  align-items: end;
  gap: clamp(2px, 0.45vw, 7px);
  height: 110px;
  background: repeating-linear-gradient(to top, var(--line) 0 1px, transparent 1px 27.5px);
}
.op-bar {
  background: linear-gradient(180deg, #216bc3, #7fb6f5);
  min-height: 1px;
  border-radius: 4px 4px 0 0;
}
.op-chart-labels,
.op-popular div {
  display: flex;
  justify-content: space-between;
  gap: 7px;
  color: var(--muted);
  font-size: 12px;
}
.op-popular div {
  padding-block: 4px;
}
.op-popular dd {
  font-variant-numeric: tabular-nums;
  color: var(--ink);
  font-weight: 650;
}
.op-note {
  font-size: 12px;
}
.op-empty {
  padding: 14px 12px;
  border-radius: 9px;
  background: var(--bg);
}
.op-count {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: #8a4a06;
  background: #fff3e2;
  font-weight: 700;
}
.op-attention ul {
  list-style: none;
  padding: 0;
}
.op-attention li + li {
  border-top: 1px solid var(--line);
}
.op-attention a {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 9px;
  padding: 12px 0;
}
.op-attention a strong {
  color: var(--ink);
}
.op-attention a:hover strong {
  text-decoration: underline;
}
.op-attention a small {
  display: block;
  color: var(--muted);
  margin-top: 3px;
}
.op-attention a svg {
  color: var(--blue);
  flex: none;
}
.op-services > header {
  margin-bottom: 10px;
}
.op-service {
  grid-template-rows: auto;
  align-content: stretch;
}
.op-service header {
  display: flex;
  gap: 9px;
  align-items: center;
}
.op-service header p,
.op-service footer,
.op-quota small,
.op-subscription p {
  font-size: 12px;
  color: var(--muted);
}
.op-service footer {
  border-top: 1px solid var(--line);
  padding-top: 8px;
  align-self: end;
}
.op-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 9px;
  flex: none;
}
.op-orange {
  color: #8a4a06;
  background: #fff1df;
}
.op-blue {
  color: var(--blue);
  background: var(--blue-soft);
}
.op-green {
  color: #176340;
  background: #e2f6ea;
}
.op-warning {
  color: #85470b;
  font-weight: 600;
  font-size: 12px;
}
.op-quota p {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 3px 8px;
  font-size: 12px;
}
.op-service progress {
  display: block;
  width: 100%;
  height: 9px;
  accent-color: var(--blue);
}
#seguimiento-supabase progress {
  accent-color: #168448;
}
.op-subscription {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.75fr) minmax(0, 1fr);
  align-items: start;
  gap: 12px;
  border-top: 1px solid var(--line);
  padding: 12px 0 3px;
}
.op-hostinger > button {
  justify-self: start;
}
.op-subscription p {
  margin-top: 2px;
}
.op-editor {
  border-top: 1px solid var(--line);
  padding-top: 12px;
}
.op-editor fieldset {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 12px;
}
.op-editor legend {
  padding-inline: 4px;
  font-weight: 650;
}
.op-check {
  display: flex;
  align-items: center;
  gap: 6px;
}
.op-actions {
  justify-content: flex-start;
}
.op-saved {
  background: var(--green-soft);
  color: #185940;
  padding: 10px;
  border-radius: 9px;
}
.op [id^='seguimiento-'] {
  scroll-margin-top: 105px;
}
.op [id^='seguimiento-']:target {
  outline: 2px solid var(--blue);
  outline-offset: 2px;
}
@media (max-width: 1090px) {
  .op-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .op-primary {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 530px) {
  .op-grid,
  .op-subscription,
  .op-editor fieldset {
    grid-template-columns: 1fr;
  }
  .op-subscription {
    gap: 7px;
    padding-bottom: 8px;
  }
  .op-segments button {
    min-height: 44px;
  }
}
</style>
