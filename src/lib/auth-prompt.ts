// Aviso «Crea tu cuenta para continuar». Se navega libre sin cuenta; se pide al comprar,
// reservar, cotizar, escribir por WhatsApp o guardar favoritos. El diálogo vive en el layout
// (components/sucre/AccountPrompt.vue) y lleva a /login con ?volver= para regresar aquí.
import { ref } from 'vue';
import { useSession } from './session';

export type AccountReason = 'comprar' | 'reservar' | 'cotizar' | 'whatsapp' | 'favoritos';

const reason = ref<AccountReason | null>(null);
const back = ref('');

export function useAccountPrompt() {
  return { reason, back, close: () => (reason.value = null) };
}

/**
 * true = hay sesión y se puede seguir. Sin sesión abre el aviso y devuelve false.
 * `volver` es la página a la que se regresa después de ingresar (por defecto, la actual).
 */
export function requireAccount(why: AccountReason, volver?: string): boolean {
  if (useSession().user) return true;
  back.value =
    volver ??
    (typeof window === 'undefined'
      ? '/'
      : window.location.pathname + window.location.search + window.location.hash);
  reason.value = why;
  return false;
}
