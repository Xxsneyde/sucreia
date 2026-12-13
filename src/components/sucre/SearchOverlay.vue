<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { ArrowLeft, ChevronRight, Search, X } from '@lucide/vue';
import type { Business } from '@/domain/types';
import { matchingProducts, relevance } from '@/domain/search';
import { sectors, sentenceCase } from '@/domain/sectors';
import { businessHref, thumbnail } from '@/domain/studio';
import { currency } from '@/domain/rules';
import { score, useDirectory } from '@/lib/directory';
import SectorIcon from './SectorIcon.vue';
// Buscador en pantalla completa: resultados mientras se escribe (negocios y productos), con
// tolerancia a errores y sinónimos (src/domain/search.ts). Enter o «Ver todos» aplica la
// búsqueda a la página; tocar un resultado abre el negocio o el producto.
const props = defineProps<{ query: string; examples: string[] }>();
const emit = defineEmits<{ search: [query: string]; close: [] }>();
const directory = useDirectory();
const q = ref(props.query);
const input = ref<HTMLInputElement | null>(null);

const ranked = computed(() => {
  const text = q.value.trim();
  if (!text) return [] as { b: Business; r: number }[];
  return directory.stores.value
    .map((b) => ({ b, r: relevance(b, text) }))
    .filter((x) => x.r > 0)
    .sort((a, b) => b.r - a.r || score(b.b) - score(a.b));
});
const businesses = computed(() => ranked.value.slice(0, 6).map((x) => x.b));
const products = computed(() =>
  ranked.value
    .flatMap(({ b }) =>
      matchingProducts(b, q.value).map((p) => ({
        key: `${b.id}:${p.id}`,
        name: p.name,
        business: b,
        price: b.products.find((x) => x.id === p.id)?.price ?? 0,
        href: `${businessHref(b.id)}&producto=${encodeURIComponent(p.id)}`,
      })),
    )
    .slice(0, 6),
);
const featured = sectors.slice(0, 8);

function submit(text = q.value) {
  emit('search', text.trim());
}
function pick(text: string) {
  q.value = text;
  submit(text);
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close');
}
let overflow = '';
onMounted(async () => {
  void directory.load();
  overflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKey);
  await nextTick();
  input.value?.focus();
});
onBeforeUnmount(() => {
  document.body.style.overflow = overflow;
  document.removeEventListener('keydown', onKey);
});
</script>
<template>
  <Teleport to="body">
    <div class="so" role="dialog" aria-modal="true" aria-label="Buscar en SucreIA">
      <form class="so-bar" role="search" @submit.prevent="submit()">
        <button
          type="button"
          class="so-icon"
          aria-label="Cerrar la búsqueda"
          @click="emit('close')"
        >
          <ArrowLeft :size="22" />
        </button>
        <label class="so-field">
          <Search :size="19" aria-hidden="true" />
          <span class="sr-only">Buscar negocios, productos o servicios</span>
          <input
            ref="input"
            v-model="q"
            type="search"
            enterkeyhint="search"
            autocomplete="off"
            placeholder="Pizza, plomero, médico…"
          />
          <button
            v-if="q"
            type="button"
            class="so-icon so-clear"
            aria-label="Borrar"
            @click="q = ''"
          >
            <X :size="18" />
          </button>
        </label>
      </form>

      <div class="so-body" aria-live="polite">
        <template v-if="!q.trim()">
          <h2 class="so-title">Prueba buscar</h2>
          <div class="so-chips">
            <button v-for="e in examples" :key="e" type="button" class="so-chip" @click="pick(e)">
              <Search :size="15" aria-hidden="true" /> {{ e }}
            </button>
          </div>
          <h2 class="so-title">Categorías</h2>
          <ul class="so-list">
            <li v-for="s in featured" :key="s.id">
              <NuxtLink
                :to="{ path: '/', query: { sector: s.id } }"
                class="so-row"
                @click="emit('close')"
              >
                <span class="so-thumb so-thumb--icon"
                  ><SectorIcon :sector="s.id" :size="20"
                /></span>
                <span class="so-main"
                  ><strong>{{ s.id }}</strong></span
                >
                <ChevronRight :size="18" class="so-chev" />
              </NuxtLink>
            </li>
          </ul>
        </template>

        <template v-else>
          <p v-if="!directory.ready.value" class="loader" role="status">Buscando…</p>
          <template v-else-if="businesses.length">
            <h2 class="so-title">Negocios</h2>
            <ul class="so-list">
              <li v-for="b in businesses" :key="b.id">
                <NuxtLink :to="businessHref(b.id)" class="so-row" @click="emit('close')">
                  <span class="so-thumb">
                    <img v-if="b.logo || b.cover" :src="thumbnail(b.logo || b.cover)" alt="" />
                    <template v-else>{{ b.name.slice(0, 1) }}</template>
                  </span>
                  <span class="so-main">
                    <strong>{{ sentenceCase(b.name) }}</strong>
                    <small>{{ b.category }} · {{ b.municipality }}</small>
                  </span>
                  <ChevronRight :size="18" class="so-chev" />
                </NuxtLink>
              </li>
            </ul>
            <template v-if="products.length">
              <h2 class="so-title">Productos y servicios</h2>
              <ul class="so-list">
                <li v-for="p in products" :key="p.key">
                  <NuxtLink :to="p.href" class="so-row" @click="emit('close')">
                    <span class="so-thumb so-thumb--icon"><Search :size="18" /></span>
                    <span class="so-main">
                      <strong>{{ p.name }}</strong>
                      <small>{{ sentenceCase(p.business.name) }}</small>
                    </span>
                    <span v-if="p.price" class="so-price">{{ currency(p.price) }}</span>
                  </NuxtLink>
                </li>
              </ul>
            </template>
            <button type="button" class="sx-btn sx-btn--block so-all" @click="submit()">
              Ver {{ ranked.length === 1 ? 'el resultado' : `los ${ranked.length} resultados` }}
            </button>
          </template>
          <div v-else class="so-empty">
            <strong>No encontramos «{{ q.trim() }}»</strong>
            <p>Prueba con otra palabra, por ejemplo el producto o el servicio que necesitas.</p>
          </div>
        </template>
      </div>
    </div>
  </Teleport>
</template>
<style scoped>
.so {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  animation: so-in 0.18s ease-out;
}
@keyframes so-in {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .so {
    animation: none;
  }
}
.so-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: max(10px, env(safe-area-inset-top)) 12px 10px 6px;
  background: var(--navy-900);
}
.so-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #fff;
  cursor: pointer;
}
.so-field {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  padding: 0 4px 0 14px;
  border-radius: 999px;
  background: #fff;
  color: var(--muted);
}
.so-field input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 16px;
  color: var(--ink);
}
.so-field input::-webkit-search-cancel-button {
  display: none;
}
.so-clear {
  width: 38px;
  height: 38px;
  color: var(--muted);
}
.so-body {
  flex: 1;
  overflow-y: auto;
  padding: 8px 16px 32px;
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  box-sizing: border-box;
}
.so-title {
  margin: 18px 4px 10px;
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
}
.so-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.so-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: #fff;
  color: var(--ink);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.so-list {
  list-style: none;
  margin: 0;
  padding: 0;
  background: #fff;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: var(--shadow);
}
.so-list li + li {
  border-top: 1px solid var(--line);
}
.so-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 60px;
  padding: 8px 14px;
  color: var(--ink);
  text-decoration: none;
}
.so-thumb {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  overflow: hidden;
  background: var(--blue-soft);
  color: var(--navy-800);
  font-weight: 700;
}
.so-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.so-thumb--icon {
  background: var(--green-soft);
  color: var(--green-dark);
}
.so-main {
  flex: 1;
  min-width: 0;
  display: grid;
}
.so-main strong,
.so-main small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.so-main small {
  color: var(--muted);
}
.so-chev {
  color: #b6c6dc;
  flex: none;
}
.so-price {
  font-weight: 600;
  white-space: nowrap;
}
.so-all {
  margin-top: 18px;
}
.so-empty {
  text-align: center;
  padding: 48px 16px;
}
.so-empty p {
  color: var(--muted);
}
</style>
