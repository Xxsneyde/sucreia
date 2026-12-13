export const OPERATIONS_PATH = '/admin/seguimiento';

/** Categorías de páginas. Se excluyen parámetros, identificadores y datos personales. */
export const trafficPages = {
  '/ingresar': 'Ingreso',
  '/buscar': 'Buscar negocios',
  '/tienda': 'Páginas de negocios',
  '/mapa': 'Mapa',
  '/recursos-de-apoyo': 'Recursos de apoyo',
  '/registro-negocio': 'Registro de negocios',
  '/panel/configurar': 'Registro de negocios',
  '/carrito': 'Carrito',
} as const;
export type TrafficPage = keyof typeof trafficPages;

export function trafficPage(value: unknown): TrafficPage | null {
  if (typeof value !== 'string') return null;
  const path = value.replace(/\/+$/, '');
  return Object.hasOwn(trafficPages, path) ? (path as TrafficPage) : null;
}

export interface DashboardSettings {
  sms: { credits: number; signaturePending: boolean };
  hosting: { amount: number; renewal: string };
  ecommerce: { amount: number; renewal: string };
}

export interface EmailQuota {
  used: number;
  limit: number | null;
  resetsAt: string | null;
}

export interface OperationsDashboard {
  today: string;
  settings: DashboardSettings;
  recordedAt: { sms: string; hosting: string; ecommerce: string };
  traffic: { day: string; page: TrafficPage; views: number }[];
  sms: { state: 'manual' | 'live' | 'unavailable'; credits: number; checkedAt: string };
  email:
    | { state: 'setup' | 'unavailable' }
    | {
        state: 'live';
        daily: EmailQuota;
        monthly: EmailQuota;
        checkedAt: string;
      };
  database: { usedBytes: number | null; limitBytes: number };
}
