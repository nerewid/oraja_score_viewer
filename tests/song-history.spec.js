// 更新履歴の曲名検索と、曲ごとの履歴表示
const { test, expect, loadAndProcess, daySection, texts } = require('./helpers.js');
const { EXPECTED } = require('./fixtures/dataset.js');

const visibleDays = (page) => page.locator('#results-area .date-section:visible');

test('曲名で絞り込むと、該当する曲のある日だけが残り、ページネーションも連動する', async ({ page }) => {
    await loadAndProcess(page);
    const info = page.locator('#results-page-info');
    const count = page.locator('#song-search-count');

    await expect(count).toHaveText('');
    await page.fill('#song-search', 'beta first');

    // Beta First の更新は 13日（初プレイ + BP 更新 12日）
    await expect(count).toHaveText('該当: 1曲');
    await expect(visibleDays(page)).toHaveCount(13);
    await expect(info).toHaveText('1-13 / 13日');
    expect(new Set(await texts(page.locator('li.title-item:visible .song-title-link')))).toEqual(new Set(['β1 Beta First']));

    // 絞り込んだ状態でページを送れる
    await page.selectOption('#results-items-per-page', '10');
    await expect(info).toHaveText('1-10 / 13日');
    await page.click('#results-next-page');
    await expect(info).toHaveText('11-13 / 13日');
    await expect(visibleDays(page)).toHaveCount(3);

    // 検索を消すと全件に戻る（1ページ目から）
    await page.fill('#song-search', '');
    await expect(count).toHaveText('');
    await expect(info).toHaveText(`1-10 / ${EXPECTED.historyDays}日`);
    await expect(visibleDays(page)).toHaveCount(10);
});

test('該当する曲が無い見出しは隠し、同じ日でも該当する曲だけを表示する', async ({ page }) => {
    await loadAndProcess(page, { dayBoundaryHour: 4 });   // 06/10 に Alpha One（Hard）と Alpha Two（BPのみ）が並ぶ

    await page.fill('#song-search', 'alpha two');
    await expect(page.locator('#song-search-count')).toHaveText('該当: 1曲');
    await expect(visibleDays(page)).toHaveCount(1);
    const june10 = daySection(page, '2026/06/10');
    expect(await texts(june10.locator('h3:visible'))).toEqual(['BP更新のみ']);
    expect(await texts(june10.locator('li.title-item:visible'))).toEqual(['α2 Alpha Two BP 50 → 40']);

    // 部分一致。「alpha」は Alpha One と Alpha Two に該当する（Shared Song のレベル表記 α は別の文字）
    await page.fill('#song-search', 'alpha');
    await expect(page.locator('#song-search-count')).toHaveText('該当: 2曲');
    expect(await texts(june10.locator('h3:visible'))).toEqual(['新規Hard', 'BP更新のみ', 'スコア更新']);
});

test('全角・大文字で入力しても検索できる', async ({ page }) => {
    await loadAndProcess(page);

    await page.fill('#song-search', 'ＢＥＴＡ　ＨＡＲＤ');
    await expect(page.locator('#song-search-count')).toHaveText('該当: 1曲');
    await expect(visibleDays(page)).toHaveCount(1);
    await expect(visibleDays(page).locator('h2')).toContainText('2026/05/20');

    // レベル表記でも検索できる
    await page.fill('#song-search', 'β10');
    await expect(visibleDays(page).locator('h2')).toContainText('2026/06/12');
});

test('該当する曲が無いときはその旨を表示する', async ({ page }) => {
    await loadAndProcess(page);
    const empty = page.locator('#song-search-empty');

    await expect(empty).toBeHidden();
    await page.fill('#song-search', 'この曲は存在しない');
    await expect(empty).toBeVisible();
    await expect(empty).toHaveText('該当する曲がありません。');
    await expect(page.locator('#song-search-count')).toHaveText('該当: 0曲');
    await expect(visibleDays(page)).toHaveCount(0);
    await expect(page.locator('#results-page-info')).toHaveText('0-0 / 0日');
    await expect(page.locator('#results-next-page')).toBeDisabled();

    await page.fill('#song-search', '');
    await expect(empty).toBeHidden();
    await expect(visibleDays(page)).toHaveCount(EXPECTED.historyDays);
});

test('曲名をクリックすると、その曲の更新が新しい順に一覧表示される', async ({ page }) => {
    await loadAndProcess(page);
    const dialog = page.locator('#song-history-dialog');
    const rows = () => page.locator('#song-history-rows tr').evaluateAll((trs) => trs.map((tr) => [...tr.cells].map((cell) => cell.textContent)));

    await expect(dialog).toBeHidden();
    await daySection(page, '2025/03/05').locator('.song-title-link', { hasText: 'β1 Beta First' }).click();

    await expect(dialog).toBeVisible();
    await expect(page.locator('#song-history-title')).toHaveText('β1 Beta First');
    expect(await texts(dialog.locator('thead th'))).toEqual(['日付', 'ランプ', 'BP', 'スコア', 'スコアレート']);
    const betaFirst = await rows();
    expect(betaFirst).toHaveLength(13);
    // BP のみ更新した日は、ランプ・スコア・スコアレートは「-」
    expect(betaFirst[0]).toEqual(['2025/03/12', '-', '289 → 288', '-', '-']);
    // 初プレイの日はランプ・BP・スコアすべて
    expect(betaFirst[12]).toEqual(['2025/02/20', 'Failed', 'Not Played → 300', '0 → 100', '10.00%']);

    // 「閉じる」ボタンで閉じる
    await page.click('#song-history-close');
    await expect(dialog).toBeHidden();

    // スコアのみ更新した曲は、BP は変化なしの値をそのまま表示する
    await daySection(page, '2026/06/12').locator('.song-title-link').click();
    await expect(page.locator('#song-history-title')).toHaveText('α1/β10 Shared Song');
    expect(await rows()).toEqual([['2026/06/12', '-', '10', '2,000 → 2,100', '70.00%']]);

    // Esc キーでも閉じる
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // 同じ日に複数回プレイした曲は、その日の結果が1行にまとまる
    await daySection(page, '2026/06/10').locator('.song-title-link').first().click();
    expect(await rows()).toEqual([['2026/06/10', 'Hard', 'Not Played → 20', '0 → 1,600', '80.00%']]);

    // ダイアログの外側をクリックしても閉じる
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
});

test('英語表示では、検索と履歴ダイアログの文言も英語になる', async ({ page }) => {
    await loadAndProcess(page, { lang: 'en' });

    await expect(page.locator('#song-search')).toHaveAttribute('placeholder', 'Filter by song title');
    await page.fill('#song-search', 'beta hard');
    await expect(page.locator('#song-search-count')).toHaveText('Songs matched: 1');
    await expect(page.locator('#results-page-info')).toHaveText('1-1 / 1 days');

    await page.locator('.song-title-link:visible').first().click();
    expect(await texts(page.locator('#song-history-dialog thead th'))).toEqual(['Date', 'Lamp', 'BP', 'Score', 'Score Rate']);
    await expect(page.locator('#song-history-close')).toHaveText('Close');
});
