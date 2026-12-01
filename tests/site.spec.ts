import {expect,test} from '@playwright/test';
import messages from "../src/messages.json" with {type:"json"};

const card='[data-home-experience]';
test.use({permissions: ['clipboard-write', 'clipboard-read']});

test('interface labels follow the selected language',async({page})=>{
  await page.goto('/');
  expect(await page.locator('.home-tabs').innerText()).toContain('ROM 档案');
  await page.goto('/en/');
  const english=await page.locator('.home-tabs').innerText();
  expect(/[\u4e00-\u9fff]/.test(english)).toBe(false);
  expect(english).toContain('ROM Archive');
  await page.goto('/ja/');
  expect(await page.locator('.home-tabs').innerText()).toContain('ROM アーカイブ');
});

test('the card holds every section',async({page})=>{
  await page.goto('/en/');
  const home=page.locator(card);
  await expect(home).toBeVisible();
  await expect(page.locator('[data-home-counter]')).toHaveText('01 / 05');
  await expect(home.getByRole('heading',{name:'AnRain.'})).toBeVisible();
  await expect(home.locator('[data-showcase]')).toBeVisible();
  if((page.viewportSize()?.width??1000)>700){
    await home.locator('[data-command]').fill('rom');
    await home.locator('[data-command]').press('Enter');
    await expect(page.locator('[data-home-counter]')).toHaveText('02 / 05');
  }else{
    await expect(home.locator('[data-command]')).toBeHidden();
  }
  await page.locator('[data-home-tab][aria-controls="home-rom"]:visible').click();
  await expect(home.locator('[data-folder]')).toHaveCount(4);
  await home.locator('[data-folder="native"]').click();
  await expect(home.locator('[data-archive-browser]')).toBeVisible();
  await expect(home.locator('.archive-file:not([hidden])')).toHaveCount(2);
  await home.locator('[data-archive-up]').click();
  await page.locator('[data-home-tab][aria-controls="home-lab"]:visible').click();
  await expect(home.getByLabel('Comparison slot A')).toHaveValue('i5-12400f');
  await expect(home.locator('#hx-tier li button').first()).toBeVisible();
  await page.locator('[data-home-tab][aria-controls="home-projects"]:visible').click();
  await expect(home.locator('.panel-projects li')).toHaveCount(6);
  await page.locator('[data-home-tab][aria-controls="home-contact"]:visible').click();
  await expect(home.locator('.contact-line')).toHaveCount(3);
  await expect(page.locator('footer')).toHaveCount(0);
});

test('the archive filters, opens a release and links straight to one',async({page})=>{
  await page.goto('/#post-2');
  const home=page.locator(card);
  await expect(home.locator('[data-archive-post]')).toBeVisible();
  await expect(home.locator('[data-post-title]')).toContainText('Flyme 12.7');
  await expect(page.locator('#support')).toBeVisible();
  await page.keyboard.press('Escape');
  await home.locator('[data-archive-post]').hover();
  await page.mouse.wheel(0,400);
  await expect(home.locator('[data-archive-post]')).toBeVisible();
  await home.locator('[data-archive-back]').click();
  await expect(home.locator('[data-archive-browser]')).toBeVisible();
  await expect(home.locator('.archive-file:not([hidden])')).toHaveCount(3);
  await home.locator('[data-archive-up]').click();
  await expect(home.locator('[data-folder]')).toHaveCount(4);
});

test('section urls render the same card with that panel open',async({page})=>{
  await page.goto('/lab/');
  await expect(page.locator('#home-lab')).toHaveClass(/is-active/);
  await page.goto('/en/rom/');
  await expect(page.locator('#home-rom')).toHaveClass(/is-active/);
  await expect(page.locator('[data-folder]')).toHaveCount(4);
  await page.goto('/post/2/');
  await expect(page.locator('[data-archive-post]')).toBeVisible();
  await expect(page.locator('#support')).toBeVisible();
});

test('language choice keeps the card and switches locale',async({page})=>{
  await page.goto('/');
  await page.locator('.home-tools .languages summary').click();
  await page.locator('.home-tools .languages a[lang=ja]').click();
  await expect(page).toHaveURL(/\/ja\/$/);
  await expect(page.locator('[data-home-experience]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang','ja');
  await expect(page.locator('[data-home-counter]')).toHaveText('01 / 05');
});

test('public index lists canonical pages and release records',async({request})=>{
  const response=await request.get('/llms.txt');
  expect(response.ok()).toBeTruthy();
  const text=await response.text();
  expect(text).toMatch(/^# AnRainStudio\n/);
  expect(text).toContain('/rom/');
  expect(text).not.toContain('pwd=');
});

test('contact channels copy and open support inside the card', async ({page}) => {
  await page.goto('/en/contact/');
  const home=page.locator(card);
  await expect(home.locator('.contact-line')).toHaveCount(3);
  await expect(home.locator('.contact-line .value').first()).toHaveText('@AnRainStu');
  await home.locator('.copy-qq').click();
  await expect(home.locator('.copy-qq em')).toHaveText('Copied ✓');
  await home.locator('#home-contact .support').click();
  await expect(page.locator('#support')).toBeVisible();
  await expect(page.locator('#support img')).toHaveAttribute('src', '/support.jpg');
  await page.keyboard.press('Escape');
  await expect(page.locator('#support')).toBeHidden();
  await home.locator('.home-support').click();
  await expect(page.locator('#support')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(home.locator('.contact-line .kind')).toHaveText(['GitHub','QQ group','Support']);
});

test('metadata uses the configured site url',async({page})=>{
  await page.goto('/');
  const description='PH2 的个人工作台，记录一加 13T ROM、开源小工具和旧硬件实验。';
  expect(messages[description]).toBeTruthy();
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content',description);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href','https://phh2.top/');
  await expect(page.locator('link[rel=icon]')).toHaveAttribute('href','/logo-mark.webp');
});
