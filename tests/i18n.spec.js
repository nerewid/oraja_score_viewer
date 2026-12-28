// 言語切り替え（JP / EN）
const { test, expect, openApp, loadAndProcess, daySection, texts, JAPANESE } = require('./helpers.js');

test('英語表示では、画面の文言と aria-label に日本語が残らない', async ({ page }) => {
    await loadAndProcess(page, { lang: 'en' });

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#lang-en')).toHaveClass(/active/);

    // 更新履歴
    expect(await texts(daySection(page, '2026/06/10').locator('h3'))).toEqual(['New Hard', 'Score Update']);
    expect(await texts(daySection(page, '2026/06/11').locator('h3'))).toEqual(['BP Updates Only']);
    await page.selectOption('#results-items-per-page', '10');
    await expect(page.locator('#results-page-info')).toHaveText('1-10 / 17 days');

    // ヒートマップの見出し
    await expect(page.locator('#cal-heatmap-notes-pre .heatmap-head-label')).toHaveText('Notes');
    await expect(page.locator('#cal-heatmap-notes-pre .heatmap-head-sub')).toHaveText('Last 12 months · 4 days played');
    await expect(page.locator('#cal-heatmap-notes-pre .heatmap-monthly-toggle')).toHaveText('Show monthly');

    // 画面全体（非表示のアップロード領域を含む）と aria-label
    const bodyText = await page.evaluate(() => document.body.textContent);
    expect(bodyText).not.toMatch(JAPANESE);
    const ariaLabels = await page.locator('[aria-label]').evaluateAll((elements) => elements.map((el) => el.getAttribute('aria-label')));
    expect(ariaLabels.length).toBeGreaterThan(5);
    expect(ariaLabels.filter((label) => JAPANESE.test(label))).toEqual([]);
});

test('表示後に言語を切り替えると、ヒートマップの見出しと選択肢が切り替わる', async ({ page }) => {
    await loadAndProcess(page);
    const head = page.locator('#cal-heatmap-notes-pre');

    await expect(head.locator('.heatmap-head-label')).toHaveText('打鍵数');
    await page.click('#lang-en');
    await expect(head.locator('.heatmap-head-label')).toHaveText('Notes');
    await expect(head.locator('.heatmap-head-sub')).toHaveText('Last 12 months · 4 days played');
    expect(await page.evaluate(() => localStorage.getItem('lang'))).toBe('en');
    await expect(page.locator('#day-boundary-select option').nth(4)).toHaveText('4:00');

    await page.click('#lang-ja');
    await expect(head.locator('.heatmap-head-label')).toHaveText('打鍵数');
    await expect(page.locator('#day-boundary-select option').nth(4)).toHaveText('4:00');
});

test('難易度表ビューアも英語表示に切り替わる', async ({ page }) => {
    await openApp(page, { lang: 'en', url: '/table_viewer.html' });

    await expect(page).toHaveTitle('Browse BMS Difficulty Tables - oraja_score_viewer');
    await expect(page.locator('h1')).toHaveText('Browse BMS Difficulty Tables');
    await page.selectOption('#table-select', 'alpha');
    await expect(page.locator('#table-stats')).toHaveText('Total songs: 5 / Levels: 3');
});
