import { test, expect, type Locator } from '@playwright/test';
import { currency } from '../../src/domain/rules.ts';
import {
  account,
  admin,
  fits,
  pickFromLibrary,
  publishedStore,
  registerBusiness,
  signIn,
} from './helpers.ts';

test('registro en siete pasos, revisión de la administración y negocio visible para los clientes', async ({
  page,
  browser,
}) => {
  // Recorrido largo (siete pasos, revisión y visita): en CI puede pasar del minuto.
  test.slow();
  await account(page, 'emprendedor', 'registro');
  const name = `Delicias ${crypto.randomUUID().slice(0, 6)}`;
  const productDescription =
    'Elaborado artesanalmente en Sucre con ingredientes locales y una receta que conserva el sabor de siempre. ' +
    'Cada pedido se prepara al recibir la confirmación, con opciones de presentación para compartir o para regalar. ' +
    'Consulta con el negocio las fechas disponibles y los detalles de la entrega.';
  const id = await registerBusiness(page, {
    name,
    sector: 'Gastronomía y Alimentos',
    municipality: 'Corozal',
    description: 'Repostería artesanal y tortas personalizadas.',
    whatsapp: '+573001112233',
    largeImages: true,
    productCount: 5,
    firstProductDescription: productDescription,
  });
  expect(await fits(page)).toBe(true);

  // Hasta la aprobación no aparece en SucreIA.
  const visitor = await browser.newPage({ viewport: page.viewportSize() ?? undefined });
  await visitor.goto(`/tienda?id=${id}`);
  await expect(
    visitor.getByRole('heading', { name: 'Este negocio no está disponible' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Ver mi emprendimiento' }).click();
  await expect(page).toHaveURL(/\/panel\/?$/);
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();

  const reviewer = await browser.newPage();
  await signIn(reviewer, admin().email, admin().password);
  await reviewer.goto('/admin');
  const pending = reviewer.getByRole('button', { name: `Revisar ${name}` });
  // Filtro de municipio: Corozal lo muestra, Sampués no.
  await reviewer.getByRole('combobox', { name: 'Municipio' }).selectOption('Sampués');
  await expect(pending).toHaveCount(0);
  await expect(reviewer.getByText('No hay negocios con estos filtros.')).toBeVisible();
  await reviewer.getByRole('combobox', { name: 'Municipio' }).selectOption('Corozal');
  await reviewer
    .getByRole('combobox', { name: 'Categoría' })
    .selectOption({ label: 'Gastronomía y alimentos' });
  await pending.click();
  // Las fotos del registro (aún no publicado) se ven: portada, logo y catálogo.
  const loaded = (img: Locator) =>
    expect
      .poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0))
      .toBe(true);
  await loaded(reviewer.getByRole('img', { name: `Portada de ${name}` }));
  await loaded(reviewer.getByRole('img', { name: `Logo de ${name}` }));
  const products = reviewer.locator('.adm-products img');
  await expect(products).toHaveCount(5);
  for (const img of await products.all()) await loaded(img);
  await reviewer
    .getByLabel('Motivo o comentario para el emprendedor')
    .fill('Documentos completos.');
  // Un clic durante el desplazamiento al abrir el detalle puede perderse: se repite solo si el
  // botón sigue activo (mientras se aprueba queda deshabilitado; aprobado, ya no está).
  const approveButton = reviewer.getByRole('button', { name: 'Aprobar y publicar' });
  await expect(async () => {
    if ((await approveButton.isVisible()) && (await approveButton.isEnabled()))
      await approveButton.click();
    // Aprobado sale de «Por revisar» y se vuelve a la lista.
    await expect(reviewer.getByRole('status')).toContainText(`${name} fue aprobado`, {
      timeout: 3000,
    });
  }).toPass({ timeout: 20_000 });
  await expect(pending).toHaveCount(0);
  await reviewer.close();

  await visitor.reload();
  await expect(visitor.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(
    visitor.getByText('Repostería artesanal y tortas personalizadas.').first(),
  ).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'Contactar' })).toHaveAttribute(
    'href',
    /wa\.me\/573001112233/,
  );
  const featured = visitor.locator('.bp-mini').filter({ hasText: 'Producto estrella' });
  await expect(featured).toBeVisible();
  await expect(featured).not.toContainText(productDescription);
  const firstCardOffset = (selector: string) =>
    visitor
      .locator(selector)
      .evaluate((grid) =>
        Math.abs(
          grid.firstElementChild!.getBoundingClientRect().left - grid.getBoundingClientRect().left,
        ),
      );
  expect(await firstCardOffset('.bp-featured')).toBeLessThan(2);
  await expect(featured.locator('.bp-product-body')).toHaveCSS('text-align', 'center');
  await visitor.getByRole('button', { name: 'Ver catálogo completo (5)' }).click();
  await expect(visitor.locator('.bp-product')).toHaveCount(5);
  await expect(visitor.getByRole('button', { name: 'Ver detalles de Producto 5' })).toBeVisible();
  await expect(visitor.locator('.bp-products')).not.toContainText(productDescription);
  expect(await firstCardOffset('.bp-products')).toBeLessThan(2);
  await visitor.getByRole('button', { name: 'Ver detalles de Producto estrella' }).click();
  const product = visitor.getByRole('dialog', { name: 'Producto estrella' });
  await expect(product.getByText(productDescription, { exact: true })).toBeVisible();
  await product.getByRole('button', { name: 'Cerrar' }).click();
  expect(await fits(visitor)).toBe(true);
  await visitor.close();
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Publicado' })).toBeVisible();
});

test('editar los datos y el catálogo de un negocio publicado y verlo como cliente', async ({
  page,
  browser,
}) => {
  await account(page, 'emprendedor', 'negocio');
  const { id, design } = await publishedStore(page);
  await page.goto('/panel/perfil');
  await expect(page.getByLabel('Nombre del negocio')).toHaveValue(design.name);
  await page.getByLabel('Descripción corta').fill('Repostería artesanal y tortas personalizadas.');
  await page.getByLabel('Tu historia').fill('Hacemos tortas con recetas de la abuela.');
  await page.getByLabel('Destacado 4').fill('Desde 2022');
  // WhatsApp de otro país: el campo elige Venezuela por el indicativo.
  await page.getByLabel('WhatsApp', { exact: true }).fill('+58 412 765 4321');
  await expect(page.getByRole('combobox', { name: 'País de WhatsApp' })).toHaveValue('VE');
  await page.getByLabel('Correo', { exact: true }).fill('contacto@ejemplo.co');
  await page.getByRole('button', { name: 'Publicar cambios' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Tu negocio está publicado' }),
  ).toBeVisible();
  expect(await fits(page)).toBe(true);

  await page.goto('/panel/productos');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  const last = page.locator('.pe-item').last();
  await last.getByLabel('Nombre').fill('Cupcakes (6 und)');
  await last.getByLabel('Grupo (opcional)').fill('Postres');
  await last.getByLabel('Descripción').fill('Seis cupcakes de vainilla.');
  const price = last.getByLabel('Precio (COP)');
  await price.fill('$ 20.000');
  await expect(price).toHaveValue('20.000');
  await pickFromLibrary(last.locator('.image-field').first());
  for (let i = design.products.length + 1; i < 5; i++) {
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await last.getByLabel('Nombre').fill(`Oferta adicional ${i + 1}`);
    await last.getByLabel('Descripción').fill('Oferta de nuestro catálogo local.');
    await last.getByLabel('Precio (COP)').fill('1250000');
    await expect(last.getByLabel('Precio (COP)')).toHaveValue('1.250.000');
    await pickFromLibrary(last.locator('.image-field').first());
  }
  const finalCount = Math.max(5, design.products.length + 1);
  await expect(page.locator('.pe-item')).toHaveCount(finalCount);
  await expect(page.getByText(/En el borrador: .*Visibles para tus clientes/)).toBeVisible();
  await page.getByRole('button', { name: 'Publicar cambios' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Catálogo publicado' })).toBeVisible();
  expect(await fits(page)).toBe(true);

  const visitor = await browser.newPage();
  await visitor.goto(`/tienda?id=${id}`);
  await expect(visitor.getByRole('heading', { level: 1, name: design.name })).toBeVisible();
  await expect(
    visitor.getByText('Repostería artesanal y tortas personalizadas.').first(),
  ).toBeVisible();
  await expect(visitor.getByText('Hacemos tortas con recetas de la abuela.')).toBeVisible();
  await expect(visitor.getByText('Desde 2022')).toBeVisible();
  await expect(visitor.getByText('Sin reseñas todavía').first()).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'Contactar' })).toHaveAttribute(
    'href',
    /wa\.me\/584127654321/,
  );
  await visitor.getByRole('tab', { name: 'Productos y servicios' }).click();
  await expect(visitor.locator('.bp-product')).toHaveCount(finalCount);
  await visitor.getByRole('button', { name: 'Postres', exact: true }).click();
  await expect(visitor.locator('.bp-product')).toHaveCount(1);
  await expect(visitor.locator('.bp-product')).toContainText(currency(20000));
  expect(await fits(visitor)).toBe(true);
  await visitor.close();
});
