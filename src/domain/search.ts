// Búsqueda tolerante del buscador: entiende errores de escritura («pisa» → pizza), sinónimos
// («médico» encuentra «doctor», «técnico de aire» encuentra «aire acondicionado») y palabras a
// medio escribir («plom» → plomería). Usa las mismas palabras y sinónimos que el asistente
// (src/domain/brain/text.ts), así el buscador y el bot entienden lo mismo.
import type { Business } from './types.ts';
import { plain, sameWord, stem, stopwords, synonymsOf, words } from './brain/text.ts';

interface Indexed {
  /** Texto completo sin tildes, con las palabras reducidas a su raíz. */
  roots: string;
  /** Palabras (raíces) sin repetir. */
  tokens: string[];
  /** Nombres de los productos o servicios, para mostrarlos como resultado. */
  products: { id: string; name: string; roots: string[] }[];
}
const cache = new WeakMap<Business, Indexed>();
function indexOf(b: Business): Indexed {
  let hit = cache.get(b);
  if (!hit) {
    const text = [
      b.name,
      b.category,
      b.subcategory,
      b.municipality,
      b.description,
      ...b.products.map((p) => `${p.name} ${p.description}`),
    ].join(' ');
    const tokens = [...new Set(words(text))];
    hit = {
      roots: ` ${tokens.join(' ')} ${rootsOf(text)} `,
      tokens,
      products: b.products.map((p) => ({ id: p.id, name: p.name, roots: words(p.name) })),
    };
    cache.set(b, hit);
  }
  return hit;
}
/** Todas las palabras del texto (con las vacías) reducidas a su raíz, en orden. */
function rootsOf(text: string) {
  return plain(text)
    .split(/[^a-z0-9ñ]+/)
    .filter(Boolean)
    .map(stem)
    .join(' ');
}

/** Palabras de la búsqueda que cuentan (sin «de», «el», «necesito»…). */
export function queryTerms(query: string): string[] {
  // Como words(), pero conserva los números («burger 24», un código o un teléfono).
  return plain(query)
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length > 1 && !stopwords.has(w))
    .map((w) => (/^\d+$/.test(w) ? w : stem(w)));
}
/**
 * Palabras genéricas: ayudan a ordenar pero no son obligatorias («servicio de plomería» encuentra
 * al plomero aunque no diga «servicio»).
 */
const generic = new Set(
  'servicio tecnico tienda negocio venta producto empresa local sitio lugar mejor bueno barato economico urgente domicilio'
    .split(' ')
    .map(stem),
);

/** Qué tan bien una palabra de la búsqueda coincide con el negocio (0 = nada). */
function termScore(ix: Indexed, term: string, last: boolean): number {
  if (ix.tokens.includes(term) || ix.roots.includes(` ${term} `)) return 1;
  if (/^\d+$/.test(term)) return ix.roots.includes(` ${term}`) ? 0.8 : 0;
  // Quien sigue escribiendo: «plom» → plomería. Solo la última palabra puede estar a medias.
  if (term.length >= 3 && ix.tokens.some((t) => t.startsWith(term))) return last ? 0.9 : 0.8;
  for (const syn of synonymsOf(term)) if (ix.roots.includes(` ${syn} `)) return 0.75;
  if (ix.tokens.some((t) => sameWord(t, term))) return 0.7;
  // Sinónimo de la palabra mal escrita («medico» con error → «doctor»).
  for (const t of ix.tokens)
    if (synonymsOf(t).some((syn) => !syn.includes(' ') && sameWord(syn, term))) return 0.6;
  return 0;
}

/**
 * Relevancia del negocio para la búsqueda (0 = no aparece). Con una o dos palabras deben
 * coincidir todas; con más, basta la mayoría («busco técnico de aire en Corozal urgente»).
 */
export function relevance(b: Business, query: string): number {
  const terms = queryTerms(query);
  if (!terms.length) return 1;
  const ix = indexOf(b);
  const scores = terms.map((t, i) => termScore(ix, t, i === terms.length - 1));
  const key = terms.map((t, i) => i).filter((i) => !generic.has(terms[i]));
  const must = key.length ? key : terms.map((_, i) => i);
  const matched = must.filter((i) => scores[i] > 0).length;
  const needed = must.length <= 2 ? must.length : Math.ceil(must.length * 0.6);
  if (matched < needed) return 0;
  // El nombre del negocio pesa más que la descripción.
  const inName = terms.some((t) => words(b.name).some((w) => w === t || sameWord(w, t)));
  return scores.reduce((a, s) => a + s, 0) / terms.length + (inName ? 0.5 : 0);
}

/** Productos o servicios del negocio que responden a la búsqueda (para el buscador). */
export function matchingProducts(b: Business, query: string): { id: string; name: string }[] {
  const terms = queryTerms(query);
  if (!terms.length) return [];
  return indexOf(b).products.filter((p) =>
    terms.some((t) =>
      p.roots.some(
        (r) =>
          r === t ||
          (t.length >= 3 && r.startsWith(t)) ||
          sameWord(r, t) ||
          synonymsOf(t).includes(r),
      ),
    ),
  );
}
