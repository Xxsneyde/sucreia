<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { Check, ChevronDown, Copy, Plus, Send, Trash } from '@lucide/vue';
import { discounted, discountFor } from '@/domain/offers';
import { useStudio } from '@/lib/studio-store';
import { usePlatform } from '@/lib/platform-store';
import { api } from '@/lib/api';
import { currency } from '@/domain/rules';
import {
  MAX_CATALOG_ITEMS,
  MAX_CATALOG_PRICE,
  publicationErrors,
  thumbnail,
  type StoreProduct,
} from '@/domain/studio';
import { detailExample, detailFieldsFor } from '@/domain/product-details';
import type { CommerceStore } from '@/domain/platform';
import ImageField from '@/components/images/ImageField.vue';
import CopPriceInput from '@/components/business/CopPriceInput.vue';
import { imageUploads } from '@/lib/images';
import { useToast } from '@/lib/toast';
import { LIMITS, lengthProblem } from '@/domain/limits';
import PageTitle from '@/components/PageTitle.vue';

// Productos y servicios del negocio activo: hasta tres fotos, precio, grupo, existencias,
// duración (reservas) y la ficha técnica sugerida según el sector.
const studio = useStudio();
const platform = usePlatform();
const store = computed(
  () => studio.projects.find((s) => s.id === studio.selectedId) ?? studio.projects[0],
);
const d = computed(() => store.value?.draft);
const meta = ref<CommerceStore | null>(null);
const message = ref('');
const publishing = ref(false);
const hasRoom = computed(() => (d.value?.products.length ?? 0) < MAX_CATALOG_ITEMS);
const publishedCount = computed(() => store.value?.published?.design.products.length);
watch(
  () => store.value?.id,
  async (id) => {
    if (!id) return;
    try {
      meta.value = await api<CommerceStore>('GET', `/plataforma/negocios/${id}`);
    } catch (e) {
      message.value = (e as Error).message;
    }
  },
  { immediate: true },
);
// Cada oferta se pliega; las incompletas se ven abiertas.
const toggled = ref<Record<string, boolean>>({});
// Los servicios pueden quedar con «Precio a convenir» (precio 0); los productos necesitan precio.
const services = computed(() => !!d.value && d.value.mode !== 'products');
const incomplete = (p: StoreProduct) =>
  !p.name.trim() || !p.image || (!services.value && !(p.price > 0));
/** Servicios a los que se les quitó «a convenir» y aún no tienen precio. */
const pricing = ref<Record<string, boolean>>({});
const toAgree = (p: StoreProduct) => services.value && p.price === 0 && !pricing.value[p.id];
function setToAgree(i: number, p: StoreProduct, on: boolean) {
  pricing.value = { ...pricing.value, [p.id]: !on };
  if (on) patch(i, { price: 0 });
}
const priceText = (price: number) =>
  price > 0 ? currency(price) : services.value ? 'A convenir' : 'Precio por definir';
const isOpen = (p: StoreProduct) => toggled.value[p.id] ?? incomplete(p);
function toggle(p: StoreProduct) {
  toggled.value = { ...toggled.value, [p.id]: !isOpen(p) };
}
function setProducts(products: StoreProduct[]) {
  if (store.value && d.value) studio.update(store.value.id, { ...d.value, products });
}
function patch(i: number, change: Partial<StoreProduct>) {
  setProducts(d.value!.products.map((p, j) => (j === i ? { ...p, ...change } : p)));
}
async function add() {
  if (!hasRoom.value || publishing.value || !d.value) return;
  const product = {
    id: crypto.randomUUID(),
    name: '',
    description: '',
    price: 0,
    image: '',
    category: '',
  };
  setProducts([...d.value.products, product]);
  await nextTick();
  document.getElementById(`nombre-oferta-${product.id}`)?.focus();
}
function remove(i: number) {
  const p = d.value!.products[i];
  if (!window.confirm(`¿Quitar «${p.name || 'esta oferta'}» del catálogo?`)) return;
  setProducts(d.value!.products.filter((_, j) => j !== i));
}
/** Copia de una oferta justo debajo de ella (se abre para editarla). */
function duplicate(i: number) {
  if (!hasRoom.value || publishing.value) return;
  const list = [...d.value!.products];
  const copy = { ...structuredClone(list[i]), id: crypto.randomUUID() };
  copy.name = `${copy.name} (copia)`.slice(0, LIMITS.productName[1]);
  list.splice(i + 1, 0, copy);
  toggled.value = { ...toggled.value, [copy.id]: true };
  setProducts(list);
}
/** Lo que le falta a una oferta para quedar completa (para la etiqueta de su fila). */
function missing(p: StoreProduct): string[] {
  const out: string[] = [];
  if (!p.image) out.push('foto');
  if (!p.name.trim()) out.push('nombre');
  if (!p.description.trim()) out.push('descripción');
  if (!services.value && !(p.price > 0)) out.push('precio');
  return out;
}
const pending = computed(() => (d.value?.products ?? []).filter((p) => missing(p).length).length);
const kindName = computed(() => (d.value?.mode === 'products' ? 'producto' : 'servicio'));
/** Unidades: null = sin límite. */
const stockOf = (p: StoreProduct): number | null => meta.value?.stock[p.id] ?? null;
const stepStock = (p: StoreProduct, delta: number) =>
  stock(p.id, String(Math.max(0, (stockOf(p) ?? 0) + delta)));
/** Descuento vigente de la oferta (el del negocio o el suyo propio). */
const offOf = (p: StoreProduct) =>
  discountFor(meta.value?.discount, meta.value?.productDiscounts, p.id);
const filledDetails = (p: StoreProduct) => (p.details ?? []).filter((x) => x.value.trim()).length;
async function stock(productId: string, value: string) {
  try {
    meta.value = await platform.run<CommerceStore>(
      'PUT',
      `/negocios/${store.value!.id}/inventario`,
      {
        productId,
        quantity: value === '' ? null : Number(value),
      },
    );
    message.value = 'Existencias actualizadas.';
  } catch (e) {
    message.value = (e as Error).message;
  }
}
/** Fotos 2 y 3 del producto. */
function setGallery(i: number, slot: number, src: string) {
  const list = [...(d.value!.products[i].gallery ?? [])];
  list[slot] = src;
  const kept = list.filter(Boolean).slice(0, 2);
  patch(i, { gallery: kept.length ? kept : undefined });
}
// --- Ficha técnica: características sugeridas del sector y otras que agregue la persona ------
const suggested = computed(() => detailFieldsFor(d.value?.category ?? ''));
function detailValue(p: StoreProduct, label: string) {
  return p.details?.find((x) => x.label === label)?.value ?? '';
}
const customDetails = (p: StoreProduct) =>
  (p.details ?? []).filter((x) => !suggested.value.includes(x.label));
function setCustom(i: number, j: number, change: Partial<{ label: string; value: string }>) {
  const p = d.value!.products[i];
  const custom = customDetails(p).map((x, k) => (k === j ? { ...x, ...change } : x));
  patch(i, {
    details: [
      ...(p.details ?? []).filter((x) => suggested.value.includes(x.label)),
      ...custom,
    ].slice(0, 8),
  });
}
function addCustom(i: number) {
  const p = d.value!.products[i];
  if ((p.details?.length ?? 0) >= 8) return;
  patch(i, { details: [...(p.details ?? []), { label: '', value: '' }] });
}
function removeCustom(i: number, j: number) {
  const p = d.value!.products[i];
  const custom = customDetails(p).filter((_, k) => k !== j);
  const all = [...(p.details ?? []).filter((x) => suggested.value.includes(x.label)), ...custom];
  patch(i, { details: all.length ? all : undefined });
}
/** Las sugeridas van primero y en su orden; una vacía se quita. */
function setSuggested(i: number, label: string, value: string) {
  const rest = (d.value!.products[i].details ?? []).filter((x) => x.label !== label);
  const all = value.trim() ? [...rest, { label, value }] : rest;
  const ordered = suggested.value
    .map((l) => all.find((x) => x.label === l))
    .filter((x): x is { label: string; value: string } => !!x)
    .concat(all.filter((x) => !suggested.value.includes(x.label)));
  patch(i, { details: ordered.length ? ordered.slice(0, 8) : undefined });
}
const toast = useToast();
/** Nombre y descripción de cada oferta: mínimo y máximo de caracteres. */
const fieldErrors = computed(() =>
  (d.value?.products ?? []).flatMap((p, i) => {
    const who = p.name.trim() || `la oferta ${i + 1}`;
    const name = p.name.trim()
      ? lengthProblem(p.name, LIMITS.productName, `el nombre de «${who}»`)
      : `Escribe el nombre de la oferta ${i + 1}.`;
    const description = lengthProblem(
      p.description,
      LIMITS.productDescription,
      `la descripción de «${who}»`,
    );
    const price =
      p.price > MAX_CATALOG_PRICE
        ? `El precio de «${who}» supera ${currency(MAX_CATALOG_PRICE)}.`
        : !services.value && p.price <= 0
          ? `Indica el precio de «${who}».`
          : '';
    return [name, description, price].filter(Boolean);
  }),
);
const errors = computed(() =>
  d.value ? [...new Set([...publicationErrors(d.value), ...fieldErrors.value])] : [],
);
const count = (text: string | undefined) => [...(text ?? '').trim()].length;
async function publish() {
  if (!store.value || publishing.value || errors.value.length || imageUploads.value) return;
  publishing.value = true;
  try {
    const result = await studio.publish(store.value!.id);
    if (!result.published) {
      message.value = 'Solicitud enviada. Administración revisará tu negocio antes de publicarlo.';
      toast.info(
        'Enviado a revisión',
        'La administración revisará tu negocio antes de publicarlo.',
      );
      return;
    }
    message.value = 'Catálogo publicado.';
    toast.success('¡Publicado con éxito!', 'Tus clientes ya ven tu catálogo actualizado.');
  } catch (e) {
    message.value = (e as Error).message;
  } finally {
    publishing.value = false;
  }
}
/** Grupos ya usados, para sugerirlos al escribir. */
const groups = computed(() => [
  ...new Set(d.value?.products.map((p) => p.category?.trim()).filter(Boolean)),
]);
</script>

<template>
  <PageTitle
    eyebrow="Mi negocio · Catálogo"
    title="Productos y servicios"
    :description="
      d
        ? `${d.products.length} ${d.products.length === 1 ? kindName : `${kindName}s`}${
            pending ? ` · ${pending} con datos por completar` : ' · todo completo'
          }`
        : 'Agrega al menos una oferta con nombre, precio y una foto.'
    "
  >
    <div v-if="d" class="pe-actions">
      <button
        type="button"
        class="sx-btn sx-btn--outline"
        :disabled="!hasRoom || publishing"
        @click="add"
      >
        <Plus :size="17" /> Agregar
      </button>
      <button
        type="button"
        class="sx-btn"
        :disabled="errors.length > 0 || publishing || imageUploads > 0"
        @click="publish"
      >
        <Send :size="17" /> {{ publishing ? 'Publicando…' : 'Publicar cambios' }}
      </button>
    </div>
  </PageTitle>
  <p v-if="message" class="notice" role="status">{{ message }}</p>
  <p v-if="!studio.ready" class="loader" role="status">Cargando…</p>
  <div v-else-if="!d" class="sx-card empty">
    <h2>Primero crea tu negocio</h2>
    <NuxtLink to="/panel/perfil" class="sx-btn">Ir a datos del negocio</NuxtLink>
  </div>
  <template v-else>
    <label v-if="studio.projects.length > 1" class="sx-card pe-pick">
      Emprendimiento
      <select
        :value="store!.id"
        :disabled="publishing"
        @change="studio.select(($event.target as HTMLSelectElement).value)"
      >
        <option v-for="p in studio.projects" :key="p.id" :value="p.id">
          {{ p.draft.name || 'Sin nombre' }} · {{ p.draft.products.length }}
          {{ p.draft.mode === 'products' ? 'productos' : 'servicios' }}
        </option>
      </select>
      <span class="field-help">Elige el negocio para ver y editar sus productos o servicios.</span>
    </label>
    <p v-if="publishedCount !== undefined && publishedCount !== d.products.length" class="notice">
      En el borrador: {{ d.products.length }} · Visibles para tus clientes: {{ publishedCount }}.
      Publica los cambios para actualizar el catálogo público.
    </p>
    <p v-if="errors.length" class="notice" role="alert">{{ errors.join(' ') }}</p>
    <datalist id="pe-grupos">
      <option v-for="g in groups" :key="g" :value="g" />
    </datalist>
    <div class="pe-list" :inert="publishing">
      <article
        v-for="(p, i) in d.products"
        :key="p.id"
        :class="['sx-card', 'pe-item', { open: isOpen(p) }]"
      >
        <!-- Fila: foto, nombre, grupo, precio y estado -->
        <h2 class="pe-head">
          <button
            type="button"
            class="pe-summary"
            :aria-expanded="isOpen(p)"
            :aria-controls="`oferta-${p.id}`"
            @click="toggle(p)"
          >
            <img v-if="p.image" :src="thumbnail(p.image)" alt="" width="56" height="56" />
            <span v-else class="pe-noimg" aria-hidden="true" />
            <span class="pe-summary-main">
              <strong>{{ p.name || 'Oferta sin nombre' }}</strong>
              <small
                >{{ p.category || 'Sin grupo' }} · {{ priceText(p.price)
                }}<template v-if="d.mode === 'products' && stockOf(p) !== null">
                  · {{ stockOf(p) }} disponibles</template
                ></small
              >
            </span>
            <span v-if="missing(p).length" class="pe-badge"
              >Falta: {{ missing(p).join(', ') }}</span
            >
            <span v-else class="pe-badge pe-badge--ok"><Check :size="13" /> Completo</span>
            <ChevronDown :size="20" class="pe-chevron" aria-hidden="true" />
          </button>
        </h2>

        <div v-show="isOpen(p)" :id="`oferta-${p.id}`" class="pe-open">
          <div class="pe-body">
            <!-- Columna principal -->
            <div class="pe-main">
              <section class="pe-section">
                <h3><span class="pe-step">1</span> Información del {{ kindName }}</h3>
                <div class="pe-two">
                  <label class="pe-field"
                    >Nombre<input
                      :id="`nombre-oferta-${p.id}`"
                      :value="p.name"
                      required
                      :minlength="LIMITS.productName[0]"
                      :maxlength="LIMITS.productName[1]"
                      @input="patch(i, { name: ($event.target as HTMLInputElement).value })"
                    /><small class="pe-count"
                      >{{ count(p.name) }}/{{ LIMITS.productName[1] }}</small
                    ></label
                  >
                  <label class="pe-field"
                    >Grupo (opcional)<input
                      :value="p.category ?? ''"
                      list="pe-grupos"
                      maxlength="60"
                      placeholder="Ej.: Tortas"
                      @input="patch(i, { category: ($event.target as HTMLInputElement).value })"
                    /><small class="pe-help">Agrupa tu catálogo en la página.</small></label
                  >
                </div>
                <label class="pe-field"
                  >Descripción<textarea
                    :value="p.description"
                    rows="3"
                    :minlength="LIMITS.productDescription[0]"
                    :maxlength="LIMITS.productDescription[1]"
                    @input="patch(i, { description: ($event.target as HTMLTextAreaElement).value })"
                  />
                  <small class="pe-help pe-help--row"
                    ><span
                      >Cuenta de qué está hecho y para qué sirve (mínimo
                      {{ LIMITS.productDescription[0] }} caracteres).</span
                    ><span
                      >{{ count(p.description) }}/{{ LIMITS.productDescription[1] }}</span
                    ></small
                  >
                </label>
              </section>

              <section class="pe-section">
                <h3>
                  <span class="pe-step">2</span>
                  {{ d.mode === 'products' ? 'Precio e inventario' : 'Precio y duración' }}
                </h3>
                <div class="pe-two">
                  <div class="pe-field">
                    <label :for="`precio-${p.id}`">Precio</label>
                    <span :class="['pe-money', { off: toAgree(p) }]">
                      <span aria-hidden="true">$</span>
                      <CopPriceInput
                        :id="`precio-${p.id}`"
                        aria-label="Precio (COP)"
                        :model-value="p.price"
                        :disabled="toAgree(p)"
                        :placeholder="toAgree(p) ? 'A convenir' : 'Ej.: 25.000'"
                        @update:model-value="(price) => patch(i, { price })"
                      />
                      <em aria-hidden="true">COP</em>
                    </span>
                    <small v-if="offOf(p) && p.price" class="pe-help pe-help--ok"
                      >Con el {{ offOf(p) }} % de descuento, el cliente paga
                      {{ currency(discounted(p.price, offOf(p))) }}.</small
                    >
                    <label v-if="services" class="pe-agree"
                      ><input
                        type="checkbox"
                        :checked="toAgree(p)"
                        @change="setToAgree(i, p, ($event.target as HTMLInputElement).checked)"
                      />
                      Precio a convenir</label
                    >
                  </div>
                  <div v-if="d.mode === 'products'" class="pe-field">
                    <span>Unidades disponibles</span>
                    <div class="pe-stock-row">
                      <span :class="['pe-stepper', { off: stockOf(p) === null }]">
                        <button
                          type="button"
                          :aria-label="`Una unidad menos de ${p.name || 'esta oferta'}`"
                          :disabled="
                            !store?.published ||
                            platform.busy.value ||
                            stockOf(p) === null ||
                            stockOf(p) === 0
                          "
                          @click="stepStock(p, -1)"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min="0"
                          max="1000000"
                          aria-label="Unidades disponibles"
                          :value="stockOf(p) ?? ''"
                          placeholder="∞"
                          :disabled="!store?.published || platform.busy.value"
                          @change="stock(p.id, ($event.target as HTMLInputElement).value)"
                        />
                        <button
                          type="button"
                          :aria-label="`Una unidad más de ${p.name || 'esta oferta'}`"
                          :disabled="!store?.published || platform.busy.value"
                          @click="stepStock(p, 1)"
                        >
                          +
                        </button>
                      </span>
                      <label class="pe-agree pe-agree--inline"
                        ><input
                          type="checkbox"
                          :checked="stockOf(p) === null"
                          :disabled="!store?.published || platform.busy.value"
                          @change="
                            stock(p.id, ($event.target as HTMLInputElement).checked ? '' : '1')
                          "
                        />
                        Sin límite</label
                      >
                    </div>
                    <small class="pe-help">{{
                      store?.published
                        ? 'Al llegar a 0 se muestra «Agotado».'
                        : 'Disponible cuando publiques tu negocio.'
                    }}</small>
                  </div>
                  <label v-if="d.mode === 'booking'" class="pe-field"
                    >Duración (minutos)
                    <input
                      :value="p.duration ?? ''"
                      type="number"
                      min="10"
                      max="480"
                      step="5"
                      placeholder="La general de tu agenda"
                      @input="
                        patch(i, {
                          duration:
                            ($event.target as HTMLInputElement).value === ''
                              ? undefined
                              : Math.min(
                                  480,
                                  Math.max(
                                    10,
                                    Math.round(Number(($event.target as HTMLInputElement).value)),
                                  ),
                                ),
                        })
                      "
                  /></label>
                </div>
              </section>

              <section class="pe-section">
                <div class="pe-section-head">
                  <h3><span class="pe-step">3</span> Características</h3>
                  <span class="pe-filled"
                    >{{ filledDetails(p) }} de
                    {{ suggested.length + customDetails(p).length }} llenas</span
                  >
                </div>
                <p class="pe-help" style="margin: -6px 0 0">
                  Lo que el cliente ve al abrir el {{ kindName }}. Llena solo las que apliquen.
                </p>
                <div class="pe-two">
                  <label v-for="label in suggested" :key="label" class="pe-field pe-field--sm"
                    >{{ label }}
                    <input
                      :class="{ filled: !!detailValue(p, label).trim() }"
                      :value="detailValue(p, label)"
                      :placeholder="detailExample(label)"
                      maxlength="300"
                      @change="setSuggested(i, label, ($event.target as HTMLInputElement).value)"
                    />
                  </label>
                  <button
                    v-if="(p.details?.length ?? 0) < 8"
                    type="button"
                    class="pe-add-detail"
                    @click="addCustom(i)"
                  >
                    <Plus :size="15" /> Agregar otra característica
                  </button>
                </div>
                <div v-for="(x, j) in customDetails(p)" :key="j" class="pe-custom">
                  <label
                    ><span class="sr-only">Nombre de la característica</span
                    ><input
                      :value="x.label"
                      maxlength="60"
                      placeholder="Ej.: Relleno"
                      @change="
                        setCustom(i, j, { label: ($event.target as HTMLInputElement).value })
                      "
                  /></label>
                  <label
                    ><span class="sr-only">Valor de {{ x.label || 'la característica' }}</span
                    ><input
                      :class="{ filled: !!x.value.trim() }"
                      :value="x.value"
                      maxlength="300"
                      placeholder="Ej.: Arequipe"
                      @change="
                        setCustom(i, j, { value: ($event.target as HTMLInputElement).value })
                      "
                  /></label>
                  <button
                    type="button"
                    class="pe-icon-btn"
                    :aria-label="`Quitar ${x.label || 'característica'}`"
                    @click="removeCustom(i, j)"
                  >
                    <Trash :size="15" />
                  </button>
                </div>
              </section>
            </div>

            <!-- Columna lateral: fotos y vista previa -->
            <aside class="pe-side">
              <section class="pe-section pe-photos">
                <div class="pe-section-head">
                  <h3>Fotos</h3>
                  <span class="pe-filled"
                    >{{ (p.image ? 1 : 0) + (p.gallery?.filter(Boolean).length ?? 0) }} de 3</span
                  >
                </div>
                <ImageField
                  :label="`Foto principal de ${p.name || 'la oferta'}`"
                  :model-value="p.image"
                  @update:model-value="(v: string) => patch(i, { image: v })"
                />
                <div class="pe-extra">
                  <ImageField
                    v-for="slot in [0, 1]"
                    :key="slot"
                    :label="`Foto ${slot + 2}`"
                    :model-value="p.gallery?.[slot] ?? ''"
                    @update:model-value="(v: string) => setGallery(i, slot, v)"
                  />
                </div>
              </section>
              <section class="pe-preview" aria-label="Así lo verán tus clientes">
                <p class="pe-preview-title">Así lo verán tus clientes</p>
                <div class="pe-preview-card">
                  <div class="pe-preview-img">
                    <img v-if="p.image" :src="thumbnail(p.image)" alt="" />
                    <span v-if="offOf(p) && p.price" class="pe-preview-off">−{{ offOf(p) }}%</span>
                  </div>
                  <div class="pe-preview-body">
                    <small v-if="p.category">{{ p.category }}</small>
                    <strong>{{ p.name || `Nombre del ${kindName}` }}</strong>
                    <span v-if="p.description" class="pe-preview-desc">{{ p.description }}</span>
                    <span v-if="p.details?.length" class="pe-preview-chips">
                      <span
                        v-for="x in p.details.filter((y) => y.value).slice(0, 3)"
                        :key="x.label"
                        >{{ x.value }}</span
                      >
                    </span>
                    <span class="pe-preview-price"
                      ><b>{{
                        p.price && offOf(p)
                          ? currency(discounted(p.price, offOf(p)))
                          : priceText(p.price)
                      }}</b
                      ><s v-if="p.price && offOf(p)">{{ currency(p.price) }}</s></span
                    >
                  </div>
                </div>
              </section>
            </aside>
          </div>

          <!-- Barra inferior -->
          <footer class="pe-foot">
            <button type="button" class="pe-del" @click="remove(i)">
              <Trash :size="15" /> Quitar {{ kindName }}
            </button>
            <button type="button" class="pe-dup" :disabled="!hasRoom" @click="duplicate(i)">
              <Copy :size="15" /> Duplicar
            </button>
            <span class="pe-saved" role="status"
              ><Check :size="15" aria-hidden="true" />
              {{
                studio.saveStatus === 'saving'
                  ? 'Guardando…'
                  : studio.saveStatus === 'error'
                    ? 'No se pudo guardar'
                    : 'Cambios guardados · Publica para que tus clientes los vean'
              }}</span
            >
          </footer>
        </div>
      </article>
    </div>
    <button type="button" class="pe-add" :disabled="!hasRoom || publishing" @click="add">
      <Plus :size="18" /> Agregar otro {{ kindName }}
    </button>
  </template>
</template>

<style scoped>
.pe-actions {
  flex-wrap: wrap;
  gap: 10px;
  display: flex;
}
.pe-list {
  gap: 14px;
  display: grid;
}
.pe-item {
  padding: 0;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
  overflow: hidden;
}
.pe-item.open {
  border-color: #9fc0e8;
  box-shadow: 0 12px 32px #0a235714;
}
.pe-head {
  font-size: inherit;
  margin: 0;
}
.pe-summary {
  text-align: left;
  width: 100%;
  color: var(--ink);
  cursor: pointer;
  background: none;
  border: 0;
  align-items: center;
  gap: 14px;
  padding: 14px 18px;
  display: flex;
}
.pe-item.open .pe-summary {
  background: linear-gradient(180deg, #f7faff, #fff);
  border-bottom: 1px solid #e3eaf4;
}
.pe-summary:hover {
  background: #f8fbff;
}
.pe-noimg,
.pe-summary img {
  object-fit: cover;
  background: #eef3fa;
  border-radius: 12px;
  flex: none;
  width: 56px;
  height: 56px;
}
.pe-summary-main {
  flex: 1;
  gap: 2px;
  min-width: 0;
  display: grid;
}
.pe-summary-main strong {
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #0a2357;
  font-size: 16px;
  overflow: hidden;
}
.pe-summary-main small {
  color: var(--muted);
  font-size: 13px;
  font-weight: 400;
}
.pe-badge {
  color: #9a3412;
  background: #fff4e5;
  border-radius: 999px;
  flex: none;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
}
.pe-badge--ok {
  color: #166534;
  background: #e8f8ed;
}
.pe-chevron {
  color: #6b7c96;
  flex: none;
  transition: transform 0.2s;
}
.pe-item.open .pe-chevron {
  transform: rotate(180deg);
}
.pe-body {
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 20px;
  padding: 20px;
  display: flex;
}
.pe-main {
  flex: 999 1 520px;
  gap: 16px;
  min-width: 0;
  display: grid;
}
.pe-side {
  flex: 1 1 300px;
  gap: 16px;
  min-width: 0;
  display: grid;
}
.pe-section {
  border: 1px solid #e3eaf4;
  border-radius: 16px;
  gap: 14px;
  padding: 18px;
  display: grid;
}
.pe-section h3 {
  color: #0a2357;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: 16px;
  display: flex;
}
.pe-section-head {
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  display: flex;
}
.pe-step {
  color: #fff;
  background: #0a2357;
  border-radius: 50%;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  font-size: 13px;
  font-weight: 700;
  display: grid;
}
.pe-filled {
  color: #4a5a72;
  font-size: 12.5px;
  font-weight: 600;
}
.pe-two {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
  display: grid;
}
.pe-field {
  color: #22324a;
  align-content: start;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 600;
  display: grid;
}
.pe-field--sm {
  font-size: 13px;
}
/* Campos de texto (los del precio y las unidades tienen su propio marco). */
.pe-field > input,
.pe-field > textarea,
.pe-custom input {
  box-sizing: border-box;
  width: 100%;
  min-height: 46px;
  color: var(--ink);
  border: 1.5px solid var(--field-border, #c9d6e7);
  background: #fff;
  border-radius: 12px;
  padding: 10px 14px;
  font: inherit;
  font-size: 15px;
  font-weight: 500;
}
.pe-field > textarea {
  resize: vertical;
  min-height: 96px;
  line-height: 1.5;
}
.pe-field--sm > input,
.pe-custom input {
  min-height: 42px;
  font-size: 14px;
}
.pe-field > :is(input, textarea)::placeholder,
.pe-custom input::placeholder,
.pe-money input::placeholder {
  color: var(--field-placeholder, #8a97ab);
  font-weight: 400;
}
.pe-field > :is(input, textarea):focus,
.pe-custom input:focus {
  border-color: var(--blue);
  outline: 3px solid #1565c01f;
}
.pe-money:focus-within,
.pe-stepper:focus-within {
  border-color: var(--blue);
  outline: 3px solid #1565c01f;
}
.pe-money input,
.pe-stepper input {
  color: var(--ink);
  font: inherit;
  font-size: 15px;
  outline: none;
}
.pe-field input.filled,
.pe-custom input.filled {
  background: #f3fbf6;
  border-color: #9fd3b0;
}
.pe-count {
  color: #6b7a90;
  text-align: right;
  font-size: 12px;
  font-weight: 500;
}
.pe-help {
  color: #6b7a90;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.45;
}
.pe-help--row {
  justify-content: space-between;
  gap: 12px;
  display: flex;
}
.pe-help--ok {
  color: #15803d;
}
.pe-money {
  border: 1.5px solid var(--field-border, #c9d6e7);
  background: #fff;
  border-radius: 12px;
  align-items: stretch;
  min-height: 46px;
  display: flex;
  overflow: hidden;
}
.pe-money.off {
  background: #f5f7fa;
}
.pe-money > span {
  color: #4a5a72;
  background: #f3f7fc;
  border-right: 1px solid #dbe4f0;
  place-items: center;
  padding: 0 12px;
  font-weight: 600;
  display: grid;
}
.pe-money input {
  box-shadow: none;
  background: none;
  border: 0;
  border-radius: 0;
  flex: 1;
  min-width: 0;
  padding: 0 12px;
}
.pe-money em {
  color: #6b7a90;
  align-self: center;
  padding: 0 12px;
  font-size: 12.5px;
  font-style: normal;
  font-weight: 600;
}
.pe-stock-row {
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  display: flex;
}
.pe-stepper {
  border: 1.5px solid var(--field-border, #c9d6e7);
  background: #fff;
  border-radius: 12px;
  align-items: stretch;
  height: 46px;
  display: inline-flex;
  overflow: hidden;
}
.pe-stepper button {
  color: #0a2357;
  cursor: pointer;
  background: #f3f7fc;
  border: 0;
  width: 44px;
  font-size: 20px;
}
.pe-stepper button:disabled {
  cursor: default;
  opacity: 0.45;
}
.pe-stepper input {
  text-align: center;
  box-shadow: none;
  background: none;
  border: 0;
  border-radius: 0;
  width: 70px;
  min-height: 0;
  padding: 0;
  font-weight: 600;
}
.pe-agree {
  color: var(--text);
  cursor: pointer;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 500;
  display: flex;
}
.pe-agree input {
  accent-color: var(--blue);
  width: 18px;
  height: 18px;
}
.pe-add-detail {
  color: #1565c0;
  cursor: pointer;
  background: #f8fbff;
  border: 1.5px dashed #b6c6dc;
  border-radius: 10px;
  justify-content: center;
  align-self: end;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  font-size: 13.5px;
  font-weight: 600;
  display: flex;
}
.pe-add-detail:hover {
  border-color: #1565c0;
}
.pe-custom {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) auto;
  align-items: center;
  gap: 8px;
  display: grid;
}
.pe-icon-btn {
  color: #b42318;
  cursor: pointer;
  background: #fff;
  border: 1px solid #f1c8c4;
  border-radius: 10px;
  place-items: center;
  width: 40px;
  height: 40px;
  display: grid;
}
.pe-photos {
  align-content: start;
}
.pe-extra {
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  display: grid;
}
.pe-preview {
  background: #f3f7fc;
  border-radius: 16px;
  gap: 12px;
  padding: 16px;
  display: grid;
}
.pe-preview-title {
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #4a5a72;
  margin: 0;
  font-size: 12px;
  font-weight: 700;
}
.pe-preview-card {
  background: #fff;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 6px 18px #0a235714;
}
.pe-preview-img {
  aspect-ratio: 16/10;
  background: #eef3fa;
  position: relative;
}
.pe-preview-img img {
  object-fit: cover;
  width: 100%;
  height: 100%;
  display: block;
}
.pe-preview-off {
  color: #fff;
  background: #15803d;
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 12px;
  font-weight: 700;
  position: absolute;
  top: 10px;
  left: 10px;
}
.pe-preview-body {
  gap: 6px;
  padding: 14px;
  display: grid;
}
.pe-preview-body small {
  color: #475569;
  font-size: 11.5px;
  font-weight: 600;
}
.pe-preview-body strong {
  color: #0a2357;
  font-size: 15px;
  line-height: 1.3;
}
.pe-preview-desc {
  color: #4a5a72;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  font-size: 13px;
  display: -webkit-box;
  overflow: hidden;
}
.pe-preview-chips {
  flex-wrap: wrap;
  gap: 6px;
  display: flex;
}
.pe-preview-chips span {
  color: #22324a;
  background: #eef3fa;
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 12px;
}
.pe-preview-price {
  align-items: baseline;
  gap: 8px;
  margin-top: 2px;
  display: flex;
}
.pe-preview-price b {
  color: #0a2357;
  font-size: 18px;
}
.pe-preview-price s {
  color: #6b7a90;
  font-size: 13px;
}
.pe-foot {
  background: #fafcff;
  border-top: 1px solid #e3eaf4;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 20px;
  display: flex;
}
.pe-del,
.pe-dup {
  cursor: pointer;
  background: #fff;
  border-radius: 10px;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 14px;
  font-size: 13.5px;
  font-weight: 600;
  display: inline-flex;
}
.pe-del {
  color: #b42318;
  border: 1px solid #f1c8c4;
}
.pe-dup {
  color: #0a2357;
  border: 1px solid #dbe4f0;
}
.pe-saved {
  color: #4a5a72;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  font-size: 13px;
  display: inline-flex;
}
.pe-saved svg {
  color: #15803d;
}
.pe-add {
  color: #1565c0;
  cursor: pointer;
  background: #f8fbff;
  border: 1.5px dashed #b6c6dc;
  border-radius: 16px;
  justify-content: center;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 56px;
  margin-top: 14px;
  font-size: 15px;
  font-weight: 600;
  display: flex;
}
.pe-add:hover {
  border-color: #1565c0;
}
.pe-pick {
  gap: 6px;
  margin-bottom: 16px;
  font-weight: 600;
  display: grid;
}
.pe-pick select {
  border: 1.5px solid var(--field-border);
  background: #fff;
  border-radius: 12px;
  min-height: 44px;
  padding: 0 12px;
  font-weight: 600;
}
.pe-pick .field-help {
  margin: 0;
  font-weight: 400;
}
@media (width<=760px) {
  .pe-two {
    grid-template-columns: minmax(0, 1fr);
  }
  .pe-summary {
    flex-wrap: wrap;
  }
  .pe-summary-main {
    flex-basis: calc(100% - 110px);
  }
  .pe-body {
    padding: 14px;
  }
  .pe-saved {
    margin-left: 0;
  }
}
</style>
