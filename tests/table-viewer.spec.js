// 難易度表ビューア（table_viewer.html）
const { test, expect, openApp, texts } = require('./helpers.js');
const { SONGS } = require('./fixtures/dataset.js');

test('難易度表を選ぶと、レベルごとにまとめた曲一覧が表示される', async ({ page }) => {
    await openApp(page, { url: '/table_viewer.html' });
    await expect(page.locator('#table-select option')).toHaveCount(3);
    expect(await texts(page.locator('#table-select option'))).toEqual(['-- 難易度表を選択してください --', 'Alpha Table', 'Beta Table']);

    await page.selectOption('#table-select', 'alpha');
    await expect(page.locator('#table-title')).toHaveText('Alpha Table');
    await expect(page.locator('#table-stats')).toHaveText('総曲数: 5曲 / レベル数: 3');
    // levels の定義順
    expect(await texts(page.locator('#table-container .level-header th'))).toEqual(['α3', 'α1', 'α2']);
    expect(await texts(page.locator('#table-container td.title-cell'))).toEqual(['Alpha Three', 'Alpha One', 'Shared Song', 'Alpha Zero', 'Alpha Two']);

    // タイトルのリンク先は site_url 優先、無ければ MD5 から作るチャートページ
    const titleLink = (title) => page.locator('#table-container td.title-cell a', { hasText: title });
    await expect(titleLink('Alpha One')).toHaveAttribute('href', 'https://example.test/song/1');
    const alphaZero = SONGS.find((song) => song.title === 'Alpha Zero');
    await expect(titleLink('Alpha Zero')).toHaveAttribute('href', `https://ir.stellabms.xyz/charts/${alphaZero.md5}`);

    // URL が無い列は「-」
    const alphaTwoRow = page.locator('#table-container tr', { has: page.locator('td.title-cell', { hasText: 'Alpha Two' }) });
    expect(await texts(alphaTwoRow.locator('td.url-cell'))).toEqual(['🔗', '-']);

    // 未選択に戻すと表示を消す
    await page.selectOption('#table-select', '');
    await expect(page.locator('#table-info')).toBeHidden();
    await expect(page.locator('#table-container')).toBeEmpty();
});

test('levels の無い表は数値優先でレベルを並べる', async ({ page }) => {
    await openApp(page, { url: '/table_viewer.html' });
    await page.selectOption('#table-select', 'beta');
    expect(await texts(page.locator('#table-container .level-header th'))).toEqual(['β1', 'β2', 'β10', 'β?']);
});

test('データの形式が不正な場合はエラーメッセージを表示する', async ({ page, allowConsoleErrors }) => {
    allowConsoleErrors(/難易度表の表示エラー/);
    await openApp(page, { url: '/table_viewer.html' });
    await page.route('**/raw_difficulty_table_data/alpha.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"shortName":"α"}' }));
    await page.selectOption('#table-select', 'alpha');
    await expect(page.locator('#error-area')).toBeVisible();
    await expect(page.locator('#error-message')).toHaveText('難易度表の表示に失敗しました: 難易度表データの形式が不正です');
});
