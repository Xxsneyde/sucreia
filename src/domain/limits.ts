// Largo mínimo y máximo de los campos de texto. Los usan los formularios (para avisar mientras
// se escribe) y el servidor (que vuelve a comprobar los datos de la cuenta).

export type Limit = readonly [min: number, max: number];

export const LIMITS = {
  personName: [3, 80],
  documentNumber: [5, 12],
  homeAddress: [5, 180],
  businessName: [3, 80],
  businessDescription: [20, 220],
  businessAddress: [5, 160],
  productName: [2, 160],
  productDescription: [10, 600],
} as const satisfies Record<string, Limit>;

/** Qué le falta o sobra a un texto ('' = está bien). `label` va en minúscula: «el nombre». */
export function lengthProblem(value: string, [min, max]: Limit, label: string): string {
  const n = [...value.trim()].length;
  if (!n) return `Escribe ${label}.`;
  if (n < min) return `${capitalize(label)} debe tener al menos ${min} caracteres.`;
  if (n > max) return `${capitalize(label)} puede tener máximo ${max} caracteres.`;
  return '';
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Cédula: solo números, de 5 a 12 dígitos. */
export const validDocument = (value: string) => /^\d{5,12}$/.test(value.trim());
