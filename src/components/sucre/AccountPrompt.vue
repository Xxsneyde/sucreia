<script setup lang="ts">
import { computed } from 'vue';
import { UserPlus } from '@lucide/vue';
import { useAccountPrompt } from '@/lib/auth-prompt';
import SxModal from './SxModal.vue';
// Diálogo que pide la cuenta solo cuando hace falta (ver src/lib/auth-prompt.ts).
const { reason, back, close } = useAccountPrompt();
const why = computed(
  () =>
    ({
      comprar: 'Para hacer tu pedido',
      reservar: 'Para reservar',
      cotizar: 'Para pedir una cotización',
      whatsapp: 'Para escribirle al negocio por WhatsApp',
      favoritos: 'Para guardar tus negocios favoritos',
    })[reason.value ?? 'comprar'],
);
const login = (nueva: boolean) =>
  `/login?${nueva ? 'cuenta=nueva&' : ''}volver=${encodeURIComponent(back.value || '/')}`;
</script>
<template>
  <SxModal v-if="reason" title="Regístrate para continuar" @close="close">
    <div class="ap">
      <span class="ap-icon"><UserPlus :size="26" /></span>
      <p>
        {{ why }} necesitas una cuenta en SucreIA. Es gratis y tarda un minuto; después vuelves aquí
        mismo.
      </p>
      <NuxtLink class="sx-btn sx-btn--block" :to="login(true)" @click="close">
        Crear mi cuenta
      </NuxtLink>
      <NuxtLink class="sx-btn sx-btn--soft sx-btn--block" :to="login(false)" @click="close">
        Ya tengo cuenta
      </NuxtLink>
      <button type="button" class="ap-later" @click="close">Seguir explorando</button>
    </div>
  </SxModal>
</template>
<style scoped>
.ap {
  display: grid;
  gap: 12px;
  text-align: center;
}
.ap-icon {
  justify-self: center;
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--green-soft);
  color: var(--green-dark);
}
.ap p {
  margin: 0 0 4px;
  color: var(--text);
  line-height: 1.5;
}
.ap-later {
  min-height: 44px;
  border: 0;
  background: none;
  color: var(--muted);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
</style>
