// Lamp Viewer（難易度表ごとのランプ分布と曲リスト）
const { test, expect, loadAndProcess, texts } = require('./helpers.js');
const { SONGS } = require('./fixtures/dataset.js');

async function openLampViewer(page, table) {
    await loadAndProcess(page);
    await page.click('#tab-btn-b');
    await expect(page.locator('#difficulty-table-select option')).toHaveCount(3);   // 未選択 + 2表
    await page.selectOption('#difficulty-table-select', table);
    await expect(page.locator('#lamp-graph-area .level-item').first()).toBeVisible();
}

// 指定レベルの帯グラフのセグメントを [ランプ番号, 曲数] の配列で返す
async function segments(page, level) {
    return page.locator(`#lamp-graph-area .lamp-graph-bar[data-level="${level}"] .lamp-graph-segment`)
        .evaluateAll((elements) => elements.map((el) => [el.dataset.clearStatus, el.textContent]));
}

async function songRows(page) {
    return page.locator('#song-list-area tbody tr').evaluateAll((rows) => rows.map((row) => [...row.cells].map((cell) => cell.textContent)));
}

test('levels で指定した順にレベルが並び、ランプごとの曲数が出る', async ({ page }) => {
    await openLampViewer(page, 'alpha');

    // alpha は levels: ["3", "1", "2"]（数値順ではなく定義順）
    expect(await texts(page.locator('#lamp-graph-area .level-label'))).toEqual(['α3 (1)', 'α1 (3)', 'α2 (1)']);
    expect(await segments(page, '1')).toEqual([['6', '2'], ['5', '1']]);   // Hard 2曲、Normal 1曲
    expect(await segments(page, '2')).toEqual([['4', '1']]);               // Easy（SHA256 は songdata.db から MD5 で解決）
    expect(await segments(page, '3')).toEqual([['-1', '1']]);              // songdata.db に無い譜面は No Chart
});

test('levels の無い表は数値優先でレベルを並べ、未プレイは NoPlay になる', async ({ page }) => {
    await openLampViewer(page, 'beta');

    expect(await texts(page.locator('#lamp-graph-area .level-label'))).toEqual(['β1 (1)', 'β2 (1)', 'β10 (1)', 'β? (1)']);
    expect(await segments(page, '1')).toEqual([['1', '1']]);    // Failed
    expect(await segments(page, '10')).toEqual([['5', '1']]);   // Normal
    expect(await segments(page, '?')).toEqual([['0', '1']]);    // 譜面はあるがスコアが無い
});

test('LNモードを切り替えると、そのモードのスコアがある譜面だけ置き換わる', async ({ page }) => {
    await openLampViewer(page, 'alpha');

    await page.check('input[name="ln-mode"][value="1"]');
    // Alpha One だけ CN のスコア（FullCombo）があり、他は LN のスコアのまま
    await expect.poll(() => segments(page, '1')).toEqual([['8', '1'], ['6', '1'], ['5', '1']]);

    await page.check('input[name="ln-mode"][value="0"]');
    await expect.poll(() => segments(page, '1')).toEqual([['6', '2'], ['5', '1']]);
});

test('セグメントをクリックすると曲リストが出て、各列で並べ替えられる', async ({ page }) => {
    await openLampViewer(page, 'alpha');

    await page.click('#lamp-graph-area .lamp-graph-bar[data-level="1"] .lamp-graph-segment[data-clear-status="6"]');
    await expect(page.locator('#song-list-area h3')).toHaveText('α1 - Hard (2 songs)');
    expect(await texts(page.locator('#song-list-area thead th'))).toEqual(['譜面名 ▲', 'BP', 'Notes', 'EXスコア', 'スコアレート']);
    expect(await songRows(page)).toEqual([
        ['Alpha One', '20', '1000', '1600', '80.00%'],
        ['Alpha Zero', '35', '1200', '1500', '62.50%'],
    ]);
    // 譜面名は site_url があればリンクになる
    await expect(page.locator('#song-list-area tbody a')).toHaveAttribute('href', 'https://example.test/song/1');

    // 譜面名をもう一度クリックで降順
    await page.click('#song-list-area th[data-sort="title"]');
    expect((await songRows(page)).map((row) => row[0])).toEqual(['Alpha Zero', 'Alpha One']);

    // スコアレートの昇順 → 降順
    await page.click('#song-list-area th[data-sort="rate"]');
    expect((await songRows(page)).map((row) => row[4])).toEqual(['62.50%', '80.00%']);
    await page.click('#song-list-area th[data-sort="rate"]');
    expect((await songRows(page)).map((row) => row[4])).toEqual(['80.00%', '62.50%']);
    await expect(page.locator('#song-list-area th.sort-active')).toHaveText('スコアレート ▼');

    // セグメント以外（帯の余白）をクリックすると曲リストを閉じる
    await page.locator('#lamp-graph-area .lamp-graph-bar[data-level="1"]').dispatchEvent('click');
    await expect(page.locator('#song-list-area')).toBeEmpty();
});

test('No Chart の曲リストはスコア列の代わりに入手先URLを表示する', async ({ page }) => {
    await openLampViewer(page, 'alpha');
    const alphaThree = SONGS.find((song) => song.title === 'Alpha Three');

    await page.click('#lamp-graph-area .lamp-graph-bar[data-level="3"] .lamp-graph-segment[data-clear-status="-1"]');
    await expect(page.locator('#song-list-area h3')).toHaveText('α3 - No Chart (1 songs)');
    expect(await texts(page.locator('#song-list-area thead th'))).toEqual(['譜面名 ▲', 'BMS URL', 'Chart URL']);
    expect(await songRows(page)).toEqual([['Alpha Three', '🔗', '🔗']]);
    const links = page.locator('#song-list-area tbody td.url-cell a');
    await expect(links.nth(0)).toHaveAttribute('href', alphaThree.url);
    await expect(links.nth(1)).toHaveAttribute('href', alphaThree.url_diff);
});
