import { expect, test } from '@playwright/test';
import { press, row } from './helpers';

test('the TJ / KY switch changes every number and is remembered', async ({ page }) => {
  await page.goto('./');
  const tj = page.getByRole('button', { name: 'TJ 태진' });
  const ky = page.getByRole('button', { name: 'KY 금영' });
  await expect(tj).toHaveAttribute('aria-pressed', 'true');
  const flower = row(page, 'Flower');
  await expect(flower.locator('.code')).toHaveText('38767');

  await press(ky);
  await expect(ky).toHaveAttribute('aria-pressed', 'true');
  await expect(flower.locator('.code')).toHaveText('87983');

  await page.reload();
  await expect(page.getByRole('button', { name: 'KY 금영' })).toHaveAttribute('aria-pressed', 'true');
  await press(page.getByRole('button', { name: 'TJ 태진' }));
  await expect(row(page, 'Flower').locator('.code')).toHaveText('38767');
});
