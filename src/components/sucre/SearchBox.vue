<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Search, X } from '@lucide/vue';
import SearchOverlay from './SearchOverlay.vue';
// Campo de búsqueda de la portada. Al tocarlo se abre el buscador en pantalla completa
// (SearchOverlay), que muestra resultados mientras se escribe. Sin `live` lleva a la portada
// con ?q=; con `live` avisa la búsqueda a la página que lo usa.
const props = withDefaults(defineProps<{ query?: string; live?: boolean }>(), {
  query: '',
  live: false,
});
const emit = defineEmits<{ search: [query: string] }>();
const router = useRouter();
const open = ref(false);

// Ejemplos que se turnan en el campo: «Busca "pizza"», «Busca "plomero"»…
const examples = [
  'pizza',
  'hamburguesa',
  'plomero',
  'servicio de plomería',
  'servicio médico',
  'torta de cumpleaños',
  'técnico de aire',
  'peluquería',
  'mariscos',
  'artesanías',
];
const example = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  timer = setInterval(() => (example.value = (example.value + 1) % examples.length), 2600);
});
onBeforeUnmount(() => clearInterval(timer));

function search(q: string) {
  open.value = false;
  if (props.live) emit('search', q);
  else void router.push({ path: '/', query: q ? { q } : {} });
}
</script>
<template>
  <div class="sx-search" role="search">
    <button
      type="button"
      class="sx-search-box sx-search-open"
      :aria-label="
        query
          ? `Buscar: ${query}. Toca para cambiar la búsqueda`
          : 'Buscar negocios, productos o servicios'
      "
      @click="open = true"
    >
      <Search :size="19" aria-hidden="true" />
      <span v-if="query" class="sx-search-text">{{ query }}</span>
      <span v-else class="sx-search-hint" aria-hidden="true">
        Busca
        <Transition name="sx-swap" mode="out-in">
          <em :key="example">“{{ examples[example] }}”</em>
        </Transition>
      </span>
    </button>
    <button
      v-if="query"
      type="button"
      class="sx-search-clear"
      aria-label="Borrar la búsqueda"
      @click="search('')"
    >
      <X :size="18" />
    </button>
    <SearchOverlay
      v-if="open"
      :query="query"
      :examples="examples"
      @search="search"
      @close="open = false"
    />
  </div>
</template>
<style scoped>
.sx-search {
  position: relative;
  width: 100%;
}
.sx-search-open {
  width: 100%;
  min-height: 52px;
  padding: 0 18px;
  border: 0;
  font: inherit;
  text-align: left;
  cursor: text;
}
.sx-search-text {
  color: var(--ink);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding-right: 32px;
}
.sx-search-hint {
  color: #66758c;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sx-search-hint em {
  display: inline-block;
  font-style: normal;
  color: var(--ink);
  font-weight: 500;
}
.sx-search-clear {
  position: absolute;
  right: 8px;
  top: 50%;
  translate: 0 -50%;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}
.sx-swap-enter-active,
.sx-swap-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}
.sx-swap-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.sx-swap-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
@media (prefers-reduced-motion: reduce) {
  .sx-swap-enter-active,
  .sx-swap-leave-active {
    transition: none;
  }
}
</style>
