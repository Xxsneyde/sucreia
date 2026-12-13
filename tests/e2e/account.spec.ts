import { test, expect } from '@playwright/test';
import { account, cedula, fits, PASSWORD, register } from './helpers.ts';

test('confirmar la cuenta, completar el perfil y recuperar la contraseña desde la bandeja local', async ({
  page,
  browser,
}) => {
  // Otra cuenta ya registró esta cédula.
  const taken = cedula();
  const other = await browser.newPage();
  await account(other, 'cliente', 'cedula', 'Otra persona', taken);
  await other.close();

  const email = `cuenta-${crypto.randomUUID()}@ejemplo.co`;
  // Los datos personales se dan al registrarse; una cédula solo puede tener una cuenta.
  await register(page, email, 'cliente', 'Compradora de prueba', taken);
  await expect(page.getByRole('alert')).toContainText(
    'Ya hay una cuenta registrada con esa cédula',
  );
  await page.getByLabel('Número de cédula').fill(cedula());
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  // Después solo falta confirmar la cuenta e ingresar.
  await expect(page).toHaveURL(/ingresar\/?\?registrado=1/);
  await expect(page.getByRole('status').first()).toContainText('Tu cuenta quedó creada');
  // Sin confirmar, ingresar lleva a «Confirma tu correo».
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).last().click();
  await expect(page).toHaveURL(/verificar-correo/);
  await expect(page.getByRole('heading', { name: 'Confirma tu correo.' })).toBeVisible();
  await page.goto('/buscar');
  await expect(page).toHaveURL(/verificar-correo/);

  await page.getByRole('link', { name: 'bandeja de desarrollo' }).click();
  await page
    .locator('li')
    .filter({ hasText: email })
    .filter({ hasText: 'Verifica tu correo' })
    .getByRole('link', { name: 'Abrir enlace' })
    .click();
  await expect(page).toHaveURL(/ingresar\/?\?confirmado=1/);
  await expect(page.getByRole('status')).toContainText('¡Tu cuenta quedó confirmada!');
  await expect(page.getByLabel('Correo electrónico')).toHaveValue(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).last().click();

  // Ya dio sus datos al registrarse: entra directo a la plataforma.
  await expect(page).toHaveURL(/:\d+\/(buscar\/?)?$/);
  await page.goto('/perfil');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compradora de prueba');
  await expect(page.getByText('Correo verificado', { exact: true })).toBeVisible();
  await expect(page.getByText('Calle 20 # 18-35, Sincelejo')).toBeVisible();

  await page.getByRole('button', { name: /Hola,/ }).click();
  await page
    .locator('.sx-menu')
    .getByRole('button', { name: 'Cerrar sesión', exact: true })
    .click();
  await expect(page).toHaveURL(/ingresar/);
  await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
  await page.getByLabel('Correo de tu cuenta').fill(email);
  await page.getByRole('button', { name: 'Enviar enlace de recuperación' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  await page.getByRole('link', { name: 'bandeja de desarrollo' }).click();
  const reset = page
    .locator('li')
    .filter({ hasText: email })
    .filter({ hasText: 'Recupera tu contraseña' });
  await reset.getByRole('link', { name: 'Abrir enlace' }).click();
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('clave-nueva-2');
  await page.getByLabel('Repite la contraseña').fill('otra-clave-3');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByRole('alert')).toHaveText('Las contraseñas no coinciden.');
  await page.getByLabel('Repite la contraseña').fill('clave-nueva-2');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByRole('heading', { name: 'Ya puedes volver' })).toBeVisible();
  await page.getByRole('link', { name: 'Volver a ingresar →' }).click();
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill('clave-nueva-2');
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).last().click();
  await expect(page).toHaveURL(/:\d+\/(buscar\/?)?$/);
  expect(await fits(page)).toBe(true);
});

test('enlaces inválidos permiten volver a solicitarlos', async ({ page }) => {
  // El enlace de confirmación se usa al abrirlo.
  await page.goto('/verificar-correo?token=invalido');
  await expect(page.getByRole('alert')).toContainText('ya se usó o venció');
  await page.getByRole('link', { name: 'Iniciar sesión →' }).click();
  await expect(page).toHaveURL(/ingresar/);

  await page.goto('/recuperar?token=invalido');
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('clave-nueva-2');
  await page.getByLabel('Repite la contraseña').fill('clave-nueva-2');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByRole('alert')).toContainText('venció');
  await page.getByRole('link', { name: 'Solicitar otro enlace' }).click();
  await expect(page.getByRole('heading', { name: 'Recupera tu acceso.' })).toBeVisible();
  await expect(page.getByLabel('Correo de tu cuenta')).toBeVisible();
});
