// Estado del asistente flotante. En la página de un negocio el asistente queda configurado para
// ese negocio (responde con su catálogo y ofrece escribirle al dueño); en las demás páginas es
// el Asistente SucreIA general. «Preguntar» en una tarjeta abre el del negocio.
import { ref } from 'vue';

export interface AssistantStore {
  id: string;
  name: string;
  whatsapp: string | null;
  mode: 'products' | 'booking' | 'quote';
}

const store = ref<AssistantStore | null>(null);
const open = ref(false);

export function useAssistant() {
  return {
    store,
    open,
    /** La página de un negocio se registra al cargar y se quita al salir. */
    setStore(value: AssistantStore | null) {
      if (store.value?.id !== value?.id) open.value = false;
      store.value = value;
    },
  };
}
