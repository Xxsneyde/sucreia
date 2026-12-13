import { expect, test } from '@playwright/test';
import { account, largePng } from './helpers.ts';

test('PQRS optimiza imágenes grandes al crear y responder', async ({ page }) => {
  await account(page, 'cliente', 'adjuntos');
  await page.goto('/pqrs');
  const buffer = await largePng();
  const message = 'Necesito ayuda para actualizar los datos de mi cuenta.';
  await page.getByLabel('Mensaje', { exact: true }).fill(message);
  const compose = page.locator('.pq-form');
  await compose.locator('input[type=file]').setInputFiles({
    name: 'captura.png',
    mimeType: 'image/png',
    buffer,
  });
  await expect(compose.getByText(/captura\.webp/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();
  await expect(compose.getByText(/Solicitud recibida/)).toBeVisible();
  await page.getByRole('button', { name: new RegExp(message) }).click();
  const reply = page.locator('.pq-reply');
  await reply.getByRole('textbox').fill('Adjunto otra captura para ampliar la información.');
  await reply.locator('input[type=file]').setInputFiles({
    name: 'detalle.png',
    mimeType: 'image/png',
    buffer,
  });
  await expect(reply.getByText(/detalle\.webp/)).toBeVisible({ timeout: 20_000 });
  await reply.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(reply.getByRole('status')).toHaveText(/Mensaje enviado/);
});
