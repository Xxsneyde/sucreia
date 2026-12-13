import test from 'node:test';
import assert from 'node:assert/strict';
import { matchingProducts, relevance } from '../src/domain/search.ts';
import { sameWord } from '../src/domain/brain/text.ts';
import type { Business } from '../src/domain/types.ts';

const business = (name: string, category: string, description: string, products: string[]) =>
  ({
    id: name,
    name,
    category,
    subcategory: '',
    municipality: 'Sincelejo',
    description,
    products: products.map((p, i) => ({ id: String(i), name: p, description: '', price: 0 })),
  }) as unknown as Business;

const pizza = business('Pizzería Napoli', 'Gastronomía y Alimentos', 'Pizzas al horno', [
  'Pizza hawaiana',
]);
const doctor = business('Consultorio Dra. Pérez', 'Salud y Farmacia', 'Doctor general', [
  'Consulta general',
]);
const frio = business('Frío Total', 'Servicios', 'Instalación de aire acondicionado', [
  'Limpieza de minisplit',
]);
const plomeria = business('Hidro Sucre', 'Construcción', 'Plomería y arreglo de fugas', [
  'Destape de tubería',
]);
const found = (query: string) =>
  [pizza, doctor, frio, plomeria].filter((b) => relevance(b, query) > 0).map((b) => b.name);

test('el buscador tolera errores de escritura', () => {
  assert.deepEqual(found('pisa'), ['Pizzería Napoli']);
  assert.deepEqual(found('piza'), ['Pizzería Napoli']);
  assert.deepEqual(found('medco'), ['Consultorio Dra. Pérez']);
  assert.ok(sameWord('amburguesa', 'hamburguesa'));
  assert.ok(sameWord('servisio', 'servicio'));
  assert.ok(!sameWord('casa', 'cosa'));
});

test('el buscador entiende sinónimos y palabras genéricas', () => {
  assert.deepEqual(found('médico'), ['Consultorio Dra. Pérez']);
  assert.deepEqual(found('servicio médico'), ['Consultorio Dra. Pérez']);
  assert.deepEqual(found('técnico de aire'), ['Frío Total']);
  assert.deepEqual(found('plomero'), ['Hidro Sucre']);
  assert.deepEqual(found('servicio de plomería'), ['Hidro Sucre']);
});

test('el buscador encuentra palabras a medio escribir y muestra los productos', () => {
  assert.deepEqual(found('plom'), ['Hidro Sucre']);
  assert.deepEqual(found(''), [
    'Pizzería Napoli',
    'Consultorio Dra. Pérez',
    'Frío Total',
    'Hidro Sucre',
  ]);
  assert.deepEqual(found('torta'), []);
  // Los números cuentan: una búsqueda solo con números no muestra todos los negocios.
  assert.deepEqual(found('24'), []);
  assert.deepEqual(
    matchingProducts(pizza, 'pisa').map((p) => p.name),
    ['Pizza hawaiana'],
  );
});
