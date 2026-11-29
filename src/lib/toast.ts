// Aviso destacado que aparece arriba de la pantalla unos segundos (por ejemplo, «¡Publicado con
// éxito!»). Lo muestra SxToast, que va en el diseño principal.
import { shallowRef } from 'vue';

export interface Toast {
  id: number;
  title: string;
  text?: string;
  tone: 'success' | 'info';
}

const current = shallowRef<Toast | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
let next = 1;

function show(toast: Omit<Toast, 'id'>, ms = 5000) {
  current.value = { ...toast, id: next++ };
  clearTimeout(timer);
  timer = setTimeout(() => (current.value = null), ms);
}

export function useToast() {
  return {
    current,
    success: (title: string, text?: string) => show({ title, text, tone: 'success' }),
    info: (title: string, text?: string) => show({ title, text, tone: 'info' }),
    close() {
      clearTimeout(timer);
      current.value = null;
    },
  };
}
