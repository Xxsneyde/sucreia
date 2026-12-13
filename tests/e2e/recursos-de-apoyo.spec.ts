import { expect, test } from '@playwright/test';

test('un visitante encuentra los cinco recursos y reproduce un tutorial', async ({ page }) => {
  await page.goto('/ingresar');
  await page.getByRole('link', { name: 'Recursos de apoyo' }).click();
  await expect(page.getByRole('heading', { name: 'Recursos de apoyo', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /Ver presentación/ })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    'Cómo registrarte',
    'Cómo buscar negocios',
    'Cómo comprar',
    'Cómo vender',
  ]);
  await expect(page.locator('video')).toHaveCount(0);

  const tutorial = page.getByRole('button', { name: 'Ver tutorial: Cómo registrarte' });
  await tutorial.click();
  const dialog = page.getByRole('dialog', { name: 'Cómo registrarte' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('video source')).toHaveAttribute('src', '/recursos/registro.mp4');
  await expect
    .poll(() => dialog.locator('video').evaluate((video) => (video as HTMLVideoElement).readyState))
    .toBeGreaterThanOrEqual(2);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(tutorial).toBeFocused();
});
