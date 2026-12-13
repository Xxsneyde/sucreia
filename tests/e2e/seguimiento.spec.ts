import { expect, test } from '@playwright/test';
import { signIn } from './helpers.ts';

test('Seguimiento se abre desde Mi cuenta solo para la administración autorizada', async ({
  page,
  context,
}) => {
  await signIn(page, 'admin-0@pruebas.co', 'clave-segura-1');
  await page.goto('/perfil');
  await page.getByRole('link', { name: 'Seguimiento', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Seguimiento operativo' })).toBeVisible();
  await expect(page.getByText('2.049', { exact: true })).toBeVisible();
  await expect(page.getByText('58.900 COP')).toBeVisible();
  await expect(page.getByText('15.900 COP')).toBeVisible();
  await page.getByRole('button', { name: '7 días' }).click();
  await expect(page.getByRole('button', { name: '7 días' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await context.clearCookies();
  await signIn(page, 'admin-1@pruebas.co', 'clave-segura-1');
  await page.goto('/perfil');
  await expect(page.getByRole('heading', { name: 'Datos personales' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Seguimiento', exact: true })).toHaveCount(0);
  expect((await page.request.get('/admin/seguimiento/')).status()).toBe(404);
  expect((await page.request.get('/api/seguimiento')).status()).toBe(404);
});
