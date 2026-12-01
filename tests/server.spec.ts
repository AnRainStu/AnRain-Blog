import {expect,test} from '@playwright/test';

const origin = 'http://127.0.0.1:4362';

test('admin language switch stays on the admin path', async ({page}) => {
  await page.goto(`${origin}/admin/login`);
  await expect(page.locator('h1')).toHaveText('管理员登录');
  await page.locator('.languages summary').click();
  await page.locator('.languages a[lang=en]').click();
  await expect(page).toHaveURL(/\/admin\/login\?lang=en$/);
  await expect(page.locator('h1')).toHaveText('Admin sign-in');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Admin sign-in');
});

test('every public url serves the card', async ({page,request}) => {
  for(const path of ['/rom/','/ja/rom/','/post/2/','/lab/','/about/','/contact/','/projects/']){
    const response=await request.get(`${origin}${path}`);
    expect(response.status(),path).toBe(200);
    expect(await response.text(),path).toContain('data-home-experience');
  }
  await page.goto(`${origin}/#post-2`);
  await expect(page.locator('[data-archive-post]')).toBeVisible();
  await expect(page.locator('[data-post-title]')).toContainText('Flyme');
});

test('the card archive opens a release without leaving the home card', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}/`);
  await page.locator('[data-home-tab][aria-controls="home-rom"]:visible').click();
  await expect(page.locator('[data-folder]')).toHaveCount(4);
  await page.locator('[data-archive-deck]').dispatchEvent('wheel', {deltaY:200});
  await page.waitForTimeout(250);
  await page.locator('[data-archive-deck]').dispatchEvent('wheel', {deltaY:200});
  await expect(page.locator('[data-folder].is-current')).toHaveAttribute('data-folder','port');
  await page.locator('[data-folder="port"].is-current').click();
  await page.locator('.archive-file:not([hidden])', {hasText: 'HyperOS'}).click();
  await expect(page.locator('[data-archive-post]')).toBeVisible();
  await expect(page.locator('[data-post-title]')).toContainText('HyperOS');
  await expect(page.locator('[data-post-body]')).not.toBeEmpty();
  expect(errors).toEqual([]);
});

test('the releases api is the database truth', async ({request}) => {
  const response=await request.get(`${origin}/api/releases`);
  expect(response.ok()).toBeTruthy();
  const posts=await response.json();
  expect(posts).toHaveLength(7);
  expect(posts[0]).toMatchObject({ID:expect.any(Number),Title:expect.any(String),Body:expect.any(String)});
});

test('structured data is valid and complete', async ({page}) => {
  await page.goto(`${origin}/`);
  const raw = await page.locator('script[type="application/ld+json"]').first().textContent();
  const graph = JSON.parse(raw!)['@graph'] as Array<Record<string, unknown>>;
  expect(graph[0]['@type']).toBe('WebSite');
  expect(graph[1]['@type']).toBe('Person');
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
});
