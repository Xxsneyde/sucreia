<script setup lang="ts">
import { computed } from 'vue';
import { Heart, MapPin, MessageCircle, MessagesSquare } from '@lucide/vue';
import type { Business } from '@/domain/types';
import { sectorFor, sentenceCase } from '@/domain/sectors';
import { businessHref, thumbnail } from '@/domain/studio';
import { useSession } from '@/lib/session';
import { usePlatform } from '@/lib/platform-store';
import { canBuyRole } from '@/domain/roles';
import { whatsappUrl } from '@/domain/rules';
import { api } from '@/lib/api';
import { requireAccount } from '@/lib/auth-prompt';
import StarRating from './StarRating.vue';
import VerifiedBadge from './VerifiedBadge.vue';
// Tarjeta de resultado: foto, sector, logo y valoración, con tres acciones claras: mirar el
// catálogo (principal), preguntarle al asistente del negocio y escribirle al dueño por WhatsApp.
const props = defineProps<{ business: Business }>();
const session = useSession();
const p = usePlatform();
const href = computed(() => businessHref(props.business.id));
const sector = computed(() => sectorFor(props.business.category));
const favorite = computed(() => !!p.data.value?.favorites.includes(props.business.id));
/** Texto del botón principal según el negocio: restaurante «Ver menú», tienda «Ver productos». */
const lookLabel = computed(() => {
  const b = props.business;
  if (b.mode !== 'products') return 'Ver servicios';
  return /gastronom|aliment|bebida/i.test(b.category) ? 'Ver menú' : 'Ver productos';
});
const whatsapp = computed(() => whatsappUrl(props.business.whatsapp, props.business.name));
function writeOwner(e: Event) {
  if (!requireAccount('whatsapp')) {
    e.preventDefault();
    return;
  }
  api('POST', `/plataforma/negocios/${props.business.id}/whatsapp`).catch(() => {});
}
const art = (src?: string) => !src || src.startsWith('/art/');
async function toggle() {
  if (!requireAccount('favoritos')) return;
  try {
    await p.run('POST', `/favoritos/${props.business.id}`);
  } catch {
    /* el aviso lo muestra la página */
  }
}
</script>
<template>
  <article class="sx-biz">
    <div class="sx-biz-media">
      <NuxtLink :to="href" tabindex="-1" aria-hidden="true">
        <img
          :src="thumbnail(business.cover) || `/art/${business.theme}.svg`"
          :class="{ art: art(business.cover) }"
          alt=""
          loading="lazy"
        />
      </NuxtLink>
      <span class="sx-biz-tag">{{ sector.id }}</span>
      <span v-if="business.discount" class="sx-biz-off">Hasta −{{ business.discount }}%</span>
      <button
        v-if="!session.user || canBuyRole(session.user.role)"
        type="button"
        :class="['sx-heart', { on: favorite }]"
        :aria-pressed="favorite"
        :aria-label="
          favorite
            ? `Quitar ${business.name} de favoritos`
            : `Guardar ${business.name} en favoritos`
        "
        @click="toggle"
      >
        <Heart :size="19" />
      </button>
    </div>
    <div class="sx-biz-body">
      <div class="sx-biz-id">
        <span class="sx-logo">
          <img v-if="business.logo" :src="thumbnail(business.logo)" alt="" loading="lazy" />
          <template v-else>{{ business.name.slice(0, 1) }}</template>
        </span>
        <div style="min-width: 0">
          <h3>
            <NuxtLink :to="href">{{ sentenceCase(business.name) }}</NuxtLink
            ><VerifiedBadge v-if="business.verified" :size="17" />
          </h3>
          <span class="sx-place"><MapPin :size="13" /> {{ business.municipality }}, Sucre</span>
          <StarRating :rating="business.rating" :count="business.reviewCount ?? 0" />
        </div>
      </div>
      <p class="sx-biz-desc">{{ business.description }}</p>
      <div class="sx-biz-actions">
        <NuxtLink class="sx-btn sx-btn--sm sx-biz-look" :to="`${href}&ver=productos`">{{
          lookLabel
        }}</NuxtLink>
        <NuxtLink
          class="sx-btn sx-btn--soft sx-btn--sm sx-biz-ask"
          :to="`${href}&ver=bot`"
          :aria-label="`Preguntarle al asistente de ${business.name}`"
          ><MessagesSquare :size="16" /> Preguntar</NuxtLink
        >
        <a
          v-if="whatsapp"
          class="sx-biz-wa"
          :href="whatsapp"
          target="_blank"
          rel="noopener"
          :aria-label="`Escribirle a ${business.name} por WhatsApp`"
          @click="writeOwner"
          ><MessageCircle :size="19"
        /></a>
      </div>
    </div>
  </article>
</template>
