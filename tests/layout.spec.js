// 見た目の決まり（style.css の冒頭を参照）のうち、機械的に確かめられるもの
const { test, expect, openApp, loadAndProcess } = require('./helpers.js');

const PAGE_WIDTH = 958;

// 表示中の要素の左右端（px）。端が揃っていれば全要素で同じ値になる
async function edges(page, selectors) {
    return page.evaluate((list) => list.map((selector) => {
        const { left, right } = document.querySelector(selector).getBoundingClientRect();
        return [selector, Math.round(left), Math.round(right)];
    }), selectors);
}

async function expectAligned(page, selectors) {
    const [, left, right] = (await edges(page, ['.page-header']))[0];
    expect(right - left).toBe(PAGE_WIDTH);
    expect(await edges(page, selectors)).toEqual(selectors.map((selector) => [selector, left, right]));
}

const horizontalOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function openLampSongList(page) {
    await page.click('#tab-btn-b');
    await expect(page.locator('#difficulty-table-select option')).toHaveCount(3);
    await page.selectOption('#difficulty-table-select', 'alpha');
    await page.click('#lamp-graph-area .lamp-graph-bar[data-level="1"] .lamp-graph-segment[data-clear-status="6"]');
    await expect(page.locator('#song-list-area table')).toBeVisible();
}

test('どの画面でも、主要な要素の左右の端が揃う', async ({ page }) => {
    await loadAndProcess(page);
    await page.click('#cal-heatmap-notes-pre .heatmap-monthly-toggle');
    await expectAligned(page, ['#data-settings', '#tab-buttons', '#cal-heatmap-notes > svg', '#cal-heatmap-notes-monthly .heatmap-bars', '.score-log-header', '.date-title', '.title-item', '.pagination-container']);

    await openLampSongList(page);
    await expectAligned(page, ['#tab-buttons', '#lamp-legend', '#lamp-graph-area', '#song-list-area table']);

    await page.goto('/table_viewer.html');
    await page.selectOption('#table-select', 'alpha');
    await expect(page.locator('#table-container table')).toBeVisible();
    await expectAligned(page, ['#table-info', '#table-container table']);
});

test('狭い画面でも、ページ全体は横にはみ出さない', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    expect(await horizontalOverflow(page)).toBe(0);

    await loadAndProcess(page);
    expect(await horizontalOverflow(page)).toBe(0);
    // ヒートマップは枠の中で横スクロールし、最新の月から表示する
    const scroll = await page.locator('.heatmap-scroll').first().evaluate((el) => ({ left: el.scrollLeft, max: el.scrollWidth - el.clientWidth }));
    expect(scroll.max).toBeGreaterThan(0);
    expect(Math.abs(scroll.max - scroll.left)).toBeLessThanOrEqual(1);

    await openLampSongList(page);
    expect(await horizontalOverflow(page)).toBe(0);

    await page.goto('/table_viewer.html');
    await page.selectOption('#table-select', 'alpha');
    await expect(page.locator('#table-container table')).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(0);
});

test('目立たせるボタンは1つだけ（読み込み画面はフォルダ選択、結果画面には置かない）', async ({ page }) => {
    await openApp(page);
    await page.locator('#manual-upload > summary').click();
    await expect(page.locator('.btn-primary:visible')).toHaveCount(1);
    await expect(page.locator('#folder-picker-btn')).toHaveClass(/btn-primary/);

    await loadAndProcess(page);
    await expect(page.locator('.btn-primary:visible')).toHaveCount(0);
});

test('フォルダ選択に対応しないブラウザでは、手動選択を開いておき「データ処理開始」を目立たせる', async ({ page }) => {
    await page.addInitScript(() => { delete window.showDirectoryPicker; });
    await openApp(page);
    await expect(page.locator('#folder-picker-section')).toBeHidden();
    await expect(page.locator('#processData')).toBeVisible();
    await expect(page.locator('.btn-primary:visible')).toHaveCount(1);
    await expect(page.locator('#processData')).toHaveClass(/btn-primary/);
});

test('一覧の行はホバーで背景が変わる', async ({ page }) => {
    const background = (locator) => locator.evaluate((el) => getComputedStyle(el).backgroundColor);
    const expectHighlight = async (row, painted = row) => {
        await page.mouse.move(0, 0);
        const before = await background(painted);
        await row.hover();
        expect(await background(painted)).not.toBe(before);
    };
    await loadAndProcess(page);
    await expectHighlight(page.locator('.title-item').first());
    await openLampSongList(page);
    await expectHighlight(page.locator('.level-item').first());
    const row = page.locator('#song-list-area tbody tr').first();
    await expectHighlight(row, row.locator('td').first());
});

test('ランプの凡例とグラフは同じ色を使う', async ({ page }) => {
    await loadAndProcess(page);
    await openLampSongList(page);
    const color = (locator) => locator.evaluate((el) => getComputedStyle(el).backgroundColor);
    const legend = page.locator('#lamp-legend .lamp-label').filter({ hasText: /^Hard$/ }).locator('.lamp-swatch');
    expect(await color(legend)).toBe(await color(page.locator('.lamp-graph-segment[data-clear-status="6"]').first()));
});

test('更新履歴の曲名と数値は、同じ書体・同じ大きさで表示する', async ({ page }) => {
    await loadAndProcess(page);
    const fonts = await page.locator('.title-item').first().locator('> *').evaluateAll((elements) => elements.map((el) => {
        const { fontFamily, fontSize } = getComputedStyle(el);
        return `${fontSize} ${fontFamily}`;
    }));
    expect(fonts.length).toBeGreaterThan(3);
    expect(new Set(fonts).size).toBe(1);
});
