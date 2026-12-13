<script setup lang="ts">
import { computed, watch } from 'vue';
import { Bot, MessageCircle, X } from '@lucide/vue';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { currentLocation } from '@/lib/location';
import { useAssistant } from '@/lib/assistant';
import { requireAccount } from '@/lib/auth-prompt';
import { whatsappUrl } from '@/domain/rules';
import { sentenceCase } from '@/domain/sectors';
import { assistantIntro } from '@/domain/brain/help';
import type { BrainContext, BrainRole, Reply } from '@/domain/brain/types';
import ChatCard from './ChatCard.vue';
// Asistente flotante (esquina inferior derecha). Fuera de un negocio es el «Asistente SucreIA»;
// dentro de la página de un negocio queda configurado para ese negocio: responde con su catálogo
// (POST /api/asistente con `store`) y siempre ofrece escribirle al dueño por WhatsApp.
const { store, open } = useAssistant();
const session = useSession();
const role = computed<BrainRole>(() => session.user?.role ?? 'visitante');
const intro = computed(() => assistantIntro(role.value));
const name = computed(() => (store.value ? sentenceCase(store.value.name) : ''));
const ownerLink = computed(() =>
  store.value ? whatsappUrl(store.value.whatsapp, store.value.name) : null,
);
const storeBullets = computed(() => [
  'Catálogo y precios',
  store.value?.mode === 'products' ? 'Pedidos personalizados' : 'Reservas y cotizaciones',
  'Horario, ubicación y domicilios',
]);
const storeSuggestions = computed(() =>
  store.value?.mode === 'products'
    ? ['¿Qué me recomiendas?', '¿Hacen domicilio?', '¿Cuál es el horario?']
    : ['¿Qué servicios tienen?', '¿Cuánto cuesta?', '¿Qué días atienden?'],
);
let context: BrainContext = {};
// Cada negocio tiene su propia conversación.
watch(
  () => store.value?.id,
  () => (context = {}),
);
let location: { lat: number; lng: number } | null = null;
async function locate() {
  if (location) return;
  try {
    const here = await currentLocation();
    location = { lat: here.lat, lng: here.lng };
  } catch {
    // Sin ubicación se busca igual, sin ordenar por distancia.
  }
}
async function ask(question: string): Promise<Reply> {
  if (!store.value && /cerca de m[ií]|cerca a m[ií]|m[aá]s cerca|por aqu[ií]/i.test(question))
    await locate();
  const result = await api<{ reply: Reply; context: BrainContext }>('POST', '/asistente', {
    question,
    context,
    ...(store.value ? { store: store.value.id } : { location }),
  });
  context = result.context;
  return result.reply;
}
function writeOwner(e: Event) {
  if (!store.value || !requireAccount('whatsapp')) {
    e.preventDefault();
    return;
  }
  api('POST', `/plataforma/negocios/${store.value.id}/whatsapp`).catch(() => {});
}
</script>
<template>
  <div v-if="open" class="sx-fab-panel">
    <button
      type="button"
      class="sx-iconbtn"
      style="position: absolute; top: -14px; right: -6px; z-index: 2; width: 34px; height: 34px"
      aria-label="Cerrar asistente"
      @click="open = false"
    >
      <X :size="18" />
    </button>
    <ChatCard
      v-if="store"
      :key="store.id"
      :title="`Asistente de ${name}`"
      :greeting="`¡Hola! 👋 Soy el asistente de ${name}. Pregúntame lo que quieras de su catálogo.`"
      intro="Puedo ayudarte con:"
      :bullets="storeBullets"
      :suggestions="storeSuggestions"
      :ask="ask"
      note="Responde con la información publicada por el negocio; confirma los detalles con él."
    >
      <template v-if="ownerLink" #footer>
        <a
          class="sx-fab-owner"
          :href="ownerLink"
          target="_blank"
          rel="noopener"
          @click="writeOwner"
        >
          <MessageCircle :size="18" />
          <span>¿Prefieres hablar con el dueño? <strong>Escribir por WhatsApp</strong></span>
        </a>
      </template>
    </ChatCard>
    <ChatCard
      v-else
      key="sucreia"
      title="Asistente SucreIA"
      :greeting="intro.greeting"
      :bullets="intro.bullets"
      :suggestions="intro.suggestions"
      :ask="ask"
      note="Responde con la ayuda de SucreIA y los negocios publicados."
    />
  </div>
  <button
    v-else
    type="button"
    class="sx-fab"
    :aria-label="store ? `Preguntarle al asistente de ${name}` : 'Abrir el Asistente SucreIA'"
    @click="open = true"
  >
    <span class="sx-bot"><Bot :size="24" /></span>
    <div>
      <strong>{{ store ? `Asistente de ${name}` : 'Asistente SucreIA' }}</strong>
      <span>{{
        store ? 'Pregúntame por su catálogo y precios' : '¿Te ayudo a encontrar lo que necesitas?'
      }}</span>
    </div>
  </button>
</template>
<style scoped>
.sx-fab-owner {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  margin-top: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  background: var(--green-soft);
  color: var(--green-dark);
  font-size: 14px;
  text-decoration: none;
}
.sx-fab-owner strong {
  white-space: nowrap;
}
</style>
