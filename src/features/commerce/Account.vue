<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  BadgeCheck,
  CalendarDays,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  IdCard,
  KeyRound,
  Mail,
  MapPin,
  MessageSquareText,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  UserRound,
} from '@lucide/vue';
import { api } from '@/lib/api';
import LogoutButton from '@/components/LogoutButton.vue';
import { useSession } from '@/lib/session';
import { usePlatform } from '@/lib/platform-store';
import { useStudio } from '@/lib/studio-store';
import { businessHref, thumbnail, type StoreProject } from '@/domain/studio';
import { sentenceCase } from '@/domain/sectors';
import { LIMITS, lengthProblem } from '@/domain/limits';

// Mi cuenta: tarjeta con la persona (nombre, rol, verificación), sus datos personales (se pueden
// editar el nombre y la dirección) y, según el rol, sus emprendimientos o su actividad de compra.
const s = useSession();
const p = usePlatform();
const studio = useStudio();
const router = useRouter();

interface Profile {
  name: string;
  email: string;
  phone: string | null;
  documentNumber: string | null;
  address: string | null;
  createdAt: string | null;
}
const profile = ref<Profile | null>(null);
const loadError = ref('');
async function load() {
  try {
    profile.value = await api<Profile>('GET', '/auth/perfil');
  } catch (e) {
    loadError.value = (e as Error).message;
  }
}
onMounted(load);
watch(
  () => s.user?.id,
  (id, before) => id && before && id !== before && void load(),
);

const roleName = computed(() =>
  s.user?.role === 'emprendedor'
    ? 'Emprendedor'
    : s.user?.role === 'admin'
      ? 'Administrador'
      : 'Cliente',
);
const initials = computed(() =>
  (s.user?.name || s.user?.email || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join(''),
);
const since = computed(() =>
  profile.value?.createdAt
    ? new Date(profile.value.createdAt).toLocaleDateString('es-CO', {
        month: 'long',
        year: 'numeric',
        timeZone: 'America/Bogota',
      })
    : '',
);
// La cédula se muestra oculta hasta que la persona la pida.
const showDocument = ref(false);
const documentText = computed(() => {
  const doc = profile.value?.documentNumber;
  if (!doc) return 'Sin registrar';
  return showDocument.value ? doc : `•••• ${doc.slice(-4)}`;
});

// --- Editar nombre y dirección ---------------------------------------------------------------
const editing = ref(false);
const form = ref({ name: '', address: '' });
const busy = ref(false);
const message = ref('');
const error = ref('');
function startEdit() {
  form.value = {
    name: profile.value?.name ?? s.user?.name ?? '',
    address: profile.value?.address ?? '',
  };
  error.value = message.value = '';
  editing.value = true;
}
async function save() {
  error.value =
    lengthProblem(form.value.name, LIMITS.personName, 'tu nombre completo') ||
    lengthProblem(form.value.address, LIMITS.homeAddress, 'tu dirección');
  if (error.value || busy.value) return;
  busy.value = true;
  try {
    await api('PUT', '/auth/perfil', {
      name: form.value.name.trim(),
      address: form.value.address.trim(),
    });
    await s.refresh();
    await load();
    editing.value = false;
    message.value = 'Tus datos quedaron actualizados.';
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

// --- Emprendimientos (emprendedor) -----------------------------------------------------------
const businesses = computed(() =>
  [...studio.projects].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
);
const design = (b: StoreProject) => b.published?.design ?? b.draft;
function statusOf(b: StoreProject): { label: string; tone: 'ok' | 'wait' | 'bad' | 'off' } {
  if (b.registration === 'rejected') return { label: 'Rechazado', tone: 'bad' };
  if (b.published && b.registration !== 'pending') return { label: 'Publicado', tone: 'ok' };
  if (b.registration === 'pending' && b.publicationRequested)
    return { label: 'En revisión', tone: 'wait' };
  return { label: 'Sin publicar', tone: 'off' };
}
const publishedCount = computed(
  () => businesses.value.filter((b) => statusOf(b).tone === 'ok').length,
);
const offersCount = computed(() =>
  businesses.value.reduce((n, b) => n + design(b).products.length, 0),
);
function manage(b: StoreProject) {
  studio.select(b.id);
  void router.push('/panel');
}
</script>

<template>
  <div class="ac">
    <!-- Tarjeta principal -->
    <section class="sx-card ac-hero">
      <span class="ac-avatar" aria-hidden="true">{{ initials }}</span>
      <div class="ac-hero-main">
        <p class="eyebrow">Mi cuenta</p>
        <h1>{{ s.user?.name || 'Tu cuenta' }}</h1>
        <p class="ac-hero-meta">
          <span class="ac-chip ac-chip--role">
            <component :is="s.user?.role === 'cliente' ? ShoppingBag : Store" :size="14" />
            {{ roleName }}
          </span>
          <span v-if="s.user?.emailVerifiedAt" class="ac-chip ac-chip--ok">
            <BadgeCheck :size="14" />
            {{ s.user.verifyChannel === 'sms' ? 'Celular verificado' : 'Correo verificado' }}
          </span>
          <NuxtLink v-else class="ac-chip ac-chip--warn" to="/verificar-correo"
            >Confirma tu cuenta →</NuxtLink
          >
          <span v-if="since" class="ac-since"
            ><CalendarDays :size="14" aria-hidden="true" /> En SucreIA desde {{ since }}</span
          >
        </p>
      </div>
    </section>

    <p v-if="message" class="ac-msg" role="status"><BadgeCheck :size="18" /> {{ message }}</p>
    <p v-if="loadError" class="field-error" role="alert">{{ loadError }}</p>

    <div class="ac-grid">
      <!-- Datos personales -->
      <section class="sx-card ac-box" aria-labelledby="ac-datos">
        <header class="ac-box-head">
          <h2 id="ac-datos"><UserRound :size="20" aria-hidden="true" /> Datos personales</h2>
          <button
            v-if="!editing"
            type="button"
            class="sx-btn sx-btn--outline sx-btn--sm"
            :disabled="!profile"
            @click="startEdit"
          >
            <Pencil :size="15" /> Editar
          </button>
        </header>

        <form v-if="editing" class="ac-form" novalidate @submit.prevent="save">
          <label
            >Nombre completo
            <input
              v-model="form.name"
              required
              :minlength="LIMITS.personName[0]"
              :maxlength="LIMITS.personName[1]"
              autocomplete="name"
            />
            <small class="ac-count">{{ form.name.trim().length }}/{{ LIMITS.personName[1] }}</small>
          </label>
          <label
            >Dirección
            <input
              v-model="form.address"
              required
              :minlength="LIMITS.homeAddress[0]"
              :maxlength="LIMITS.homeAddress[1]"
              autocomplete="street-address"
            />
            <small class="ac-count"
              >{{ form.address.trim().length }}/{{ LIMITS.homeAddress[1] }}</small
            >
          </label>
          <p class="muted small" style="margin: 0">
            El correo y la cédula no se cambian desde aquí. Si necesitas corregirlos, escríbenos por
            PQRS.
          </p>
          <p v-if="error" class="field-error" role="alert">{{ error }}</p>
          <div class="ac-actions">
            <button class="sx-btn" :disabled="busy">
              {{ busy ? 'Guardando…' : 'Guardar cambios' }}
            </button>
            <button type="button" class="sx-btn sx-btn--ghost" @click="editing = false">
              Cancelar
            </button>
          </div>
        </form>

        <dl v-else class="ac-list">
          <div>
            <dt><UserRound :size="16" aria-hidden="true" /> Nombre</dt>
            <dd>{{ profile?.name || s.user?.name || '—' }}</dd>
          </div>
          <div>
            <dt><Mail :size="16" aria-hidden="true" /> Correo</dt>
            <dd>{{ s.user?.email }}</dd>
          </div>
          <div>
            <dt><IdCard :size="16" aria-hidden="true" /> Cédula</dt>
            <dd>
              {{ profile ? documentText : '…' }}
              <button
                v-if="profile?.documentNumber"
                type="button"
                class="ac-eye"
                :aria-label="showDocument ? 'Ocultar la cédula' : 'Mostrar la cédula'"
                @click="showDocument = !showDocument"
              >
                <EyeOff v-if="showDocument" :size="15" /><Eye v-else :size="15" />
              </button>
            </dd>
          </div>
          <div>
            <dt><MapPin :size="16" aria-hidden="true" /> Dirección</dt>
            <dd>{{ profile ? profile.address || 'Sin registrar' : '…' }}</dd>
          </div>
          <div v-if="s.user?.phone">
            <dt><Phone :size="16" aria-hidden="true" /> Celular</dt>
            <dd>{{ s.user.phone }}</dd>
          </div>
        </dl>

        <div class="ac-security">
          <NuxtLink to="/recuperar" class="ac-link"
            ><KeyRound :size="16" aria-hidden="true" /> Cambiar mi contraseña</NuxtLink
          >
          <NuxtLink to="/pqrs" class="ac-link"
            ><MessageSquareText :size="16" aria-hidden="true" /> Peticiones, quejas y
            reclamos</NuxtLink
          >
          <LogoutButton />
        </div>
      </section>

      <!-- Emprendedor: sus negocios -->
      <section
        v-if="s.user?.role === 'emprendedor'"
        class="sx-card ac-box"
        aria-labelledby="ac-negocios"
      >
        <header class="ac-box-head">
          <h2 id="ac-negocios"><Store :size="20" aria-hidden="true" /> Mis emprendimientos</h2>
          <NuxtLink to="/panel/configurar" class="sx-btn sx-btn--outline sx-btn--sm"
            ><Plus :size="15" /> Registrar otro</NuxtLink
          >
        </header>
        <div class="ac-stats">
          <div>
            <strong>{{ businesses.length }}</strong
            ><span>Registrados</span>
          </div>
          <div>
            <strong>{{ publishedCount }}</strong
            ><span>Publicados</span>
          </div>
          <div>
            <strong>{{ offersCount }}</strong
            ><span>Productos y servicios</span>
          </div>
        </div>
        <p v-if="!studio.ready" class="muted" role="status">Cargando tus negocios…</p>
        <div v-else-if="!businesses.length" class="ac-empty">
          <p>Aún no has registrado tu emprendimiento.</p>
          <NuxtLink to="/panel/configurar" class="sx-btn"
            ><Plus :size="16" /> Registra tu emprendimiento</NuxtLink
          >
        </div>
        <ul v-else class="ac-biz">
          <li v-for="b in businesses" :key="b.id">
            <img
              v-if="design(b).logo"
              :src="thumbnail(design(b).logo)"
              alt=""
              width="52"
              height="52"
            />
            <span v-else class="ac-biz-logo" aria-hidden="true"><Store :size="22" /></span>
            <div class="ac-biz-main">
              <strong>{{ design(b).name || 'Sin nombre' }}</strong>
              <small
                >{{ sentenceCase(design(b).category) }} · {{ design(b).municipality }} ·
                {{ design(b).products.length }}
                {{ design(b).mode === 'products' ? 'productos' : 'servicios' }}</small
              >
              <span :class="['ac-status', `ac-status--${statusOf(b).tone}`]">{{
                statusOf(b).label
              }}</span>
            </div>
            <div class="ac-biz-actions">
              <button type="button" class="sx-btn sx-btn--sm" @click="manage(b)">Gestionar</button>
              <a
                v-if="b.published"
                class="sx-btn sx-btn--ghost sx-btn--sm"
                :href="businessHref(b.id)"
                target="_blank"
                rel="noopener"
                :aria-label="`Ver la página de ${design(b).name}`"
                ><ExternalLink :size="15"
              /></a>
            </div>
          </li>
        </ul>
      </section>

      <!-- Cliente: su actividad -->
      <section
        v-else-if="s.user?.role === 'cliente'"
        class="sx-card ac-box"
        aria-labelledby="ac-act"
      >
        <header class="ac-box-head">
          <h2 id="ac-act"><ShoppingBag :size="20" aria-hidden="true" /> Tu actividad</h2>
        </header>
        <div class="ac-stats">
          <div>
            <strong>{{ p.data.value?.operations.length ?? 0 }}</strong
            ><span>Reservas y solicitudes</span>
          </div>
          <div>
            <strong>{{ p.data.value?.favorites.length ?? 0 }}</strong
            ><span>Favoritos</span>
          </div>
        </div>
        <nav class="ac-links" aria-label="Accesos de tu cuenta">
          <NuxtLink to="/pedidos" class="ac-link"
            ><ShoppingBag :size="16" aria-hidden="true" /> Mis compras y reservas →</NuxtLink
          >
          <NuxtLink to="/favoritos" class="ac-link"
            ><Heart :size="16" aria-hidden="true" /> Mis negocios favoritos →</NuxtLink
          >
        </nav>
        <div class="ac-cta">
          <Store :size="22" aria-hidden="true" />
          <div>
            <NuxtLink class="ac-cta-link" to="/emprender"
              >¿Quieres montar tu propio emprendimiento? →</NuxtLink
            >
            <p>Publícalo en SucreIA y recibe pedidos por WhatsApp.</p>
          </div>
        </div>
      </section>

      <!-- Administración -->
      <section v-else class="sx-card ac-box" aria-labelledby="ac-admin">
        <header class="ac-box-head">
          <h2 id="ac-admin"><ShieldCheck :size="20" aria-hidden="true" /> Administración</h2>
        </header>
        <p class="muted">Revisa los negocios y atiende las PQRS de SucreIA.</p>
        <NuxtLink class="sx-btn" to="/admin">Ir a administración →</NuxtLink>
      </section>
    </div>
  </div>
</template>

<style scoped>
.ac {
  gap: 18px;
  display: grid;
}
.ac-hero {
  background:
    radial-gradient(circle at 100% 0, #dcfce7 0, transparent 45%),
    linear-gradient(135deg, #fff 0%, #f3f8fe 100%);
  align-items: center;
  gap: 20px;
  padding: 26px 28px;
  display: flex;
}
.ac-avatar {
  color: #fff;
  background: linear-gradient(135deg, #15803d, #0a2357);
  border-radius: 50%;
  flex: none;
  place-items: center;
  width: 76px;
  height: 76px;
  font-size: 28px;
  font-weight: 700;
  display: grid;
  box-shadow: 0 6px 18px #0a235733;
}
.ac-hero-main {
  min-width: 0;
}
.ac-hero h1 {
  overflow-wrap: anywhere;
  margin: 2px 0 8px;
  font-size: clamp(24px, 3vw, 32px);
}
.ac-hero-meta {
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  margin: 0;
  display: flex;
}
.ac-chip {
  border-radius: 999px;
  align-items: center;
  gap: 5px;
  padding: 4px 11px;
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
  display: inline-flex;
}
.ac-chip--role {
  color: #0a2357;
  background: #e8f0fc;
}
.ac-chip--ok {
  color: #166534;
  background: #dcfce7;
}
.ac-chip--warn {
  color: #9a3412;
  background: #ffedd5;
}
.ac-since {
  color: var(--muted);
  align-items: center;
  gap: 5px;
  font-size: 13px;
  display: inline-flex;
}
.ac-msg {
  color: #166534;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: 14px;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 12px 16px;
  font-weight: 600;
  display: flex;
}
.ac-grid {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  align-items: start;
  gap: 18px;
  display: grid;
}
.ac-box {
  gap: 16px;
  padding: 22px;
  display: grid;
}
.ac-box-head {
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  display: flex;
}
.ac-box-head h2 {
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 18px;
  display: flex;
}
.ac-box-head h2 svg {
  color: var(--green);
}
.ac-list {
  margin: 0;
  display: grid;
}
.ac-list > div {
  border-bottom: 1px solid var(--line);
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
  display: flex;
}
.ac-list > div:last-child {
  border-bottom: 0;
}
.ac-list dt {
  color: var(--muted);
  flex: none;
  align-items: center;
  gap: 7px;
  font-size: 13.5px;
  font-weight: 600;
  display: flex;
}
.ac-list dd {
  color: var(--ink);
  text-align: right;
  overflow-wrap: anywhere;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-weight: 600;
  display: flex;
}
.ac-eye {
  color: var(--muted);
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: 8px;
  padding: 3px;
  display: inline-grid;
}
.ac-eye:hover {
  color: var(--ink);
  background: #f1f5f9;
}
.ac-form {
  gap: 14px;
  display: grid;
}
.ac-form label {
  gap: 6px;
  font-weight: 600;
  display: grid;
}
.ac-count {
  color: var(--muted);
  justify-self: end;
  font-size: 12px;
  font-weight: 500;
}
.ac-actions {
  flex-wrap: wrap;
  gap: 10px;
  display: flex;
}
.ac-security {
  border-top: 1px solid var(--line);
  justify-items: start;
  gap: 10px;
  padding-top: 14px;
  display: grid;
}
.ac-link {
  color: var(--ink);
  align-items: center;
  gap: 8px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
}
.ac-link:hover {
  color: var(--green-dark, #15803d);
}
.ac-links {
  gap: 10px;
  display: grid;
}
.ac-stats {
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 10px;
  display: grid;
}
.ac-stats div {
  background: #f8fbff;
  border: 1px solid var(--line);
  border-radius: 14px;
  gap: 2px;
  padding: 12px 14px;
  display: grid;
}
.ac-stats strong {
  color: var(--ink);
  font-size: 24px;
}
.ac-stats span {
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 600;
}
.ac-empty {
  text-align: center;
  border: 1.5px dashed var(--line);
  border-radius: 14px;
  justify-items: center;
  gap: 10px;
  padding: 20px;
  display: grid;
}
.ac-empty p {
  margin: 0;
}
.ac-biz {
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
}
.ac-biz li {
  border: 1px solid var(--line);
  background: #fff;
  border-radius: 14px;
  align-items: center;
  gap: 12px;
  padding: 12px;
  display: flex;
}
.ac-biz img,
.ac-biz-logo {
  object-fit: cover;
  border-radius: 12px;
  flex: none;
  width: 52px;
  height: 52px;
}
.ac-biz-logo {
  color: var(--muted);
  background: #f1f5f9;
  place-items: center;
  display: grid;
}
.ac-biz-main {
  flex: 1;
  justify-items: start;
  gap: 3px;
  min-width: 0;
  display: grid;
}
.ac-biz-main strong {
  color: var(--ink);
  overflow-wrap: anywhere;
}
.ac-biz-main small {
  color: var(--muted);
}
.ac-status {
  border-radius: 999px;
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 700;
}
.ac-status--ok {
  color: #166534;
  background: #dcfce7;
}
.ac-status--wait {
  color: #854d0e;
  background: #fef9c3;
}
.ac-status--bad {
  color: #991b1b;
  background: #fee2e2;
}
.ac-status--off {
  color: #475569;
  background: #f1f5f9;
}
.ac-biz-actions {
  flex: none;
  gap: 6px;
  display: flex;
}
.ac-cta {
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: 14px;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 14px;
  display: flex;
}
.ac-cta > svg {
  color: var(--green);
}
.ac-cta div {
  flex: 1;
  min-width: 160px;
}
.ac-cta-link {
  color: #166534;
  font-weight: 700;
  text-decoration: none;
}
.ac-cta-link:hover {
  text-decoration: underline;
}
.ac-cta p {
  color: var(--muted);
  margin: 2px 0 0;
  font-size: 13.5px;
}
@media (width<=900px) {
  .ac-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (width<=560px) {
  .ac-hero {
    text-align: center;
    flex-direction: column;
    padding: 22px 18px;
  }
  .ac-hero-meta {
    justify-content: center;
  }
  .ac-biz li {
    flex-wrap: wrap;
  }
  .ac-biz-actions {
    justify-content: flex-end;
    width: 100%;
  }
}
</style>
