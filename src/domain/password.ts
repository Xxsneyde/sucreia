// Reglas de las contraseñas nuevas (registro y recuperación). Las mismas en el sitio (lista que
// se marca mientras se escribe) y en el servidor (que las vuelve a comprobar). Las contraseñas
// que ya existen siguen sirviendo para ingresar: las reglas aplican al crear o cambiar una.

export interface PasswordRule {
  id: 'length' | 'letter' | 'number' | 'symbol';
  label: string;
  test: (password: string) => boolean;
}

export const PASSWORD_MIN = 8;

export const passwordRules: PasswordRule[] = [
  {
    id: 'length',
    label: `Mínimo ${PASSWORD_MIN} caracteres`,
    test: (p) => [...p].length >= PASSWORD_MIN,
  },
  { id: 'letter', label: 'Al menos una letra', test: (p) => /\p{L}/u.test(p) },
  { id: 'number', label: 'Al menos un número', test: (p) => /\p{N}/u.test(p) },
  {
    id: 'symbol',
    label: 'Al menos un carácter especial (por ejemplo ! # $ - _ . @)',
    // Cualquier cosa que no sea letra, número ni espacio.
    test: (p) => /[^\p{L}\p{N}\s]/u.test(p),
  },
];

const strengthLevels = [
  { label: 'Muy débil', color: '#dc2626' },
  { label: 'Débil', color: '#ea580c' },
  { label: 'Regular', color: '#ca8a04' },
  { label: 'Segura', color: '#16a34a' },
  { label: 'Muy segura', color: '#15803d' },
] as const;

/**
 * Qué tan segura es una contraseña (nivel 0 a 4) para la barra que se ve al escribirla. Cuenta
 * los requisitos cumplidos y premia el largo; las secuencias obvias (1234, abcd, «clave») bajan
 * el nivel. `bars` es cuántas de las cuatro barras se pintan.
 */
export function passwordStrength(password: string): {
  score: number;
  bars: number;
  label: string;
  color: string;
} {
  const met = passwordRules.filter((r) => r.test(password)).length;
  const length = [...password].length;
  let score = met <= 1 ? 0 : met === 2 ? 1 : met === 3 ? 2 : length >= 12 ? 4 : 3;
  // Un solo carácter repetido, secuencias obvias o una palabra común con números al final.
  if (
    /^(.)\1+$/.test(password) ||
    /0123|1234|abcd|qwer/i.test(password) ||
    /^(contrase[ñn]a|password|clave|sucreia)[^\p{L}]*$/iu.test(password)
  )
    score = Math.min(score, 1);
  return { score, bars: Math.max(1, score), ...strengthLevels[score] };
}

/** Qué le falta a la contraseña ('' = cumple todas las reglas). */
export function passwordProblem(password: string): string {
  const missing = passwordRules.filter((r) => !r.test(password));
  if (!missing.length) return '';
  return `La contraseña necesita: ${missing.map((r) => r.label.toLowerCase()).join(', ')}.`;
}
