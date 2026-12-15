import { test, expect } from '@playwright/test';

const deck = (id, content = '<a href="#">Card</a>') => `
  <div id="${id}" class="splide">
    <div class="splide__track"><div class="splide__list">
      ${Array.from({ length: 5 }, () => `<div class="splide__slide">${content}</div>`).join('')}
    </div></div>
  </div>`;

async function load(page, markup) {
  await page.setContent(markup);
  await page.addStyleTag({ path: 'dist/nano-swipe.css' });
  await page.addScriptTag({ path: 'dist/nano-swipe.js' });
}

for (const width of ['min-content', 'max-content']) {
  test(`slides size to the padded track with an author list width of ${width}`, async ({ page }) => {
    await load(page, deck('carousel', '<div class="photo"><span>Photo</span></div>'));
    const inlineWidth = width === 'min-content' ? width : '';
    await page.addStyleTag({ content: `
      #carousel { width: 420px }
      .splide__list { width: ${width} }
      .photo { aspect-ratio: 1; position: relative; overflow: hidden }
      .photo span { ${inlineWidth ? 'position: absolute' : 'display: block; width: 650px'} }
    ` });
    const list = page.locator('#carousel .splide__list');
    await list.evaluate((el, width) => { el.style.width = width; }, inlineWidth);
    await page.evaluate(() => {
      window.slider = new Splide('#carousel', {
        perPage: 2, perMove: 1, gap: '1.25rem', padding: { left: 16, right: 24 }, speed: 0,
      }).mount();
    });

    const photo = page.locator('#carousel .photo').first();
    expect(await photo.boundingBox()).toMatchObject({ width: 180, height: 180 });
    await expect(page.locator('#carousel .splide__slide.is-visible')).toHaveCount(2);
    await page.evaluate(() => slider.go('>'));
    expect(await list.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m41)).toBeCloseTo(-200);

    await page.locator('#carousel').evaluate(el => { el.style.width = '340px'; });
    await expect.poll(async () => (await photo.boundingBox()).width).toBe(140);
    expect(await list.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m41)).toBeCloseTo(-160);

    await page.evaluate(() => slider.destroy());
    expect(await list.evaluate(el => el.style.width)).toBe(inlineWidth);
  });
}

test('autoWidth preserves intrinsic and author-supplied widths', async ({ page }) => {
  await load(page, deck('carousel'));
  await page.addStyleTag({ content: '#carousel { width: 420px } #carousel .splide__slide { width: 130px }' });
  const list = page.locator('#carousel .splide__list');
  await list.evaluate(el => { el.style.width = 'max-content'; });
  await page.evaluate(() => { window.slider = new Splide('#carousel', { autoWidth: true, gap: 20 }).mount(); });
  expect(await list.evaluate(el => el.style.width)).toBe('max-content');
  expect((await page.locator('#carousel .splide__slide').first().boundingBox()).width).toBe(130);
});

test('arrow keys affect only the focused carousel, including nested carousels', async ({ page }) => {
  await load(page, `<button id="outside">Outside</button>${deck('outer')}${deck('sibling')}`);
  await page.evaluate(nested => {
    const outer = new Splide('#outer', { speed: 0 }).mount();
    outer.Components.Elements.slides[0].insertAdjacentHTML('beforeend', nested);
    const inner = new Splide('#inner', { keyboard: true, speed: 0 }).mount();
    const sibling = new Splide('#sibling', { speed: 0 }).mount();
    window.carousels = [outer, inner, sibling];
  }, deck('inner', '<div contenteditable tabindex="0">Edit</div><a href="#">Card</a>'));
  const indices = () => page.evaluate(() => carousels.map(slider => slider.index));

  await page.locator('#outside').focus();
  await page.keyboard.press('ArrowRight');
  expect(await indices()).toEqual([0, 0, 0]);

  await page.locator('#inner [contenteditable]').first().focus();
  await page.keyboard.press('ArrowRight');
  expect(await indices()).toEqual([0, 0, 0]);

  await page.locator('#inner a').first().focus();
  await page.keyboard.press('ArrowRight');
  expect(await indices()).toEqual([0, 1, 0]);

  await page.locator('#sibling a').first().focus();
  await page.keyboard.press('ArrowRight');
  expect(await indices()).toEqual([0, 1, 1]);

  await page.locator('#outer a').first().focus();
  await page.keyboard.press('ArrowRight');
  expect(await indices()).toEqual([1, 1, 1]);
});

test('keyboard can be global or disabled explicitly', async ({ page }) => {
  await load(page, `<button id="outside">Outside</button>${deck('carousel')}`);
  await page.evaluate(() => { window.slider = new Splide('#carousel', { keyboard: 'global', speed: 0 }).mount(); });
  await page.locator('#outside').focus();
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => slider.index)).toBe(1);

  await page.evaluate(() => { slider.options = { keyboard: false }; });
  await page.locator('#carousel .splide__slide.is-active').focus();
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => slider.index)).toBe(1);
});
