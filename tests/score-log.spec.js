// Score Log Viewer（日別の更新履歴）
const fs = require('fs');
const { test, expect, loadAndProcess, waitForResults, daySection, texts } = require('./helpers.js');
const { EXPECTED, FILLER_DAYS } = require('./fixtures/dataset.js');

const fillerDates = Array.from({ length: FILLER_DAYS }, (_, i) => `2025/03/${String(FILLER_DAYS - i).padStart(2, '0')}`);

test('日付の新しい順に並び、見出しにその日の打鍵数が出る', async ({ page }) => {
    await loadAndProcess(page);

    expect(await texts(page.locator('#results-area h2.date-title'))).toEqual([
        '2026/06/12 2,000 notes',
        '2026/06/11 400 notes',
        '2026/06/10 3,000 notes',
        '2026/05/20 1,200 notes',
        ...fillerDates,   // player に記録が無い日は打鍵数を出さない
        '2025/02/20 500 notes',
    ]);
    await expect(page.locator('#upload-area')).toBeHidden();
    await expect(page.locator('#tab-buttons')).toBeVisible();
});

test('同じ日の複数プレイは1件に集約され、ランプ・BP・スコアの更新が表示される', async ({ page }) => {
    await loadAndProcess(page);

    // Normal → Hard と2回更新した曲は、その日の最終ランプ・最初のBP・最良のBPで表示される
    const june10 = daySection(page, '2026/06/10');
    expect(await texts(june10.locator('h3'))).toEqual(['新規Hard', 'スコア更新']);
    expect(await texts(june10.locator('li.title-item'))).toEqual([
        'α1 Alpha One BP Not Played → 20',
        'α1 Alpha One Score 0 → 1,600 80.00%',
    ]);

    const may20 = daySection(page, '2026/05/20');
    expect(await texts(may20.locator('h3'))).toEqual(['新規ExHard', 'スコア更新']);
    expect(await texts(may20.locator('li.title-item'))).toEqual([
        'β2 Beta Hard BP 60 → 5',
        'β2 Beta Hard Score 500 → 900 75.00%',
    ]);
});

test('BPのみ・スコアのみの更新はそれぞれの見出しに分かれる', async ({ page }) => {
    await loadAndProcess(page);

    const june11 = daySection(page, '2026/06/11');
    expect(await texts(june11.locator('h3'))).toEqual(['BP更新のみ']);
    expect(await texts(june11.locator('li.title-item'))).toEqual(['α2 Alpha Two BP 50 → 40']);

    // 複数の難易度表に載っている曲は、レベル表記が「/」で連結される
    const june12 = daySection(page, '2026/06/12');
    expect(await texts(june12.locator('h3'))).toEqual(['スコア更新']);
    expect(await texts(june12.locator('li.title-item'))).toEqual(['α1/β10 Shared Song Score 2,000 → 2,100 70.00%']);
});

test('変化のない記録と、難易度表に無い譜面は表示されない', async ({ page }) => {
    await loadAndProcess(page);

    // 06/12 には Beta Hard（変化なし）と難易度表に無い譜面の記録もあるが、表示されるのは Shared Song だけ
    await expect(daySection(page, '2026/06/12').locator('li.title-item')).toHaveCount(1);
    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);
});

test('日付切り替え時刻を4時にすると、深夜のプレイが前日に入る', async ({ page }) => {
    await loadAndProcess(page, { dayBoundaryHour: 4 });

    // 06/11 01:30 の BP 更新が 06/10 に移り、06/11 の日はなくなる
    await expect(daySection(page, '2026/06/11')).toHaveCount(0);
    const june10 = daySection(page, '2026/06/10');
    expect(await texts(june10.locator('h3'))).toEqual(['新規Hard', 'BP更新のみ', 'スコア更新']);
    expect(await texts(june10.locator('li.title-item'))).toEqual([
        'α1 Alpha One BP Not Played → 20',
        'α2 Alpha Two BP 50 → 40',
        'α1 Alpha One Score 0 → 1,600 80.00%',
    ]);
    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays - 1);
});

test('結果画面で日付の切り替え時刻を変えると、その場で集計し直す', async ({ page }) => {
    await loadAndProcess(page);
    const select = page.locator('#day-boundary-select');
    const tooltips = await page.locator('#ch-tooltip').count();
    // 手動で読み込んだときは、プレイヤー欄は出ない
    await expect(page.locator('#folder-player-select')).toBeHidden();

    await select.selectOption('4');
    await expect(daySection(page, '2026/06/11')).toHaveCount(0);
    await waitForResults(page);
    expect(await texts(daySection(page, '2026/06/10').locator('h3'))).toEqual(['新規Hard', 'BP更新のみ', 'スコア更新']);

    await select.selectOption('0');
    await expect(daySection(page, '2026/06/11')).toHaveCount(1);
    await waitForResults(page);
    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);

    // 描き直しても、ヒートマップとツールチップの要素は増えない
    await expect(page.locator('#cal-heatmap-notes > svg')).toHaveCount(1);
    await expect(page.locator('#ch-tooltip')).toHaveCount(tooltips);
});

test('ページネーションで表示する日数とページを切り替えられる', async ({ page }) => {
    await loadAndProcess(page);
    const visibleDays = page.locator('#results-area .date-section:visible');
    const info = page.locator('#results-page-info');

    // 既定は100日/ページ → 全17日が1ページに収まる
    await expect(visibleDays).toHaveCount(17);
    await expect(info).toHaveText('1-17 / 17日');
    await expect(page.locator('#results-next-page')).toBeDisabled();

    await page.selectOption('#results-items-per-page', '10');
    await expect(visibleDays).toHaveCount(10);
    await expect(info).toHaveText('1-10 / 17日');
    await expect(page.locator('#results-prev-page')).toBeDisabled();
    expect(await texts(page.locator('#results-page-numbers button'))).toEqual(['1', '2']);

    await page.click('#results-next-page');
    await expect(visibleDays).toHaveCount(7);
    await expect(info).toHaveText('11-17 / 17日');
    await expect(visibleDays.first().locator('h2')).toContainText('2025/03/06');
    await expect(page.locator('#results-next-page')).toBeDisabled();
    await expect(page.locator('#results-last-page')).toBeDisabled();

    await page.click('#results-first-page');
    await expect(info).toHaveText('1-10 / 17日');
    await page.click('#results-page-numbers button:has-text("2")');
    await expect(info).toHaveText('11-17 / 17日');
});

test('JSONダウンロードは日付の昇順で、内部値を読みやすい表記に置き換える', async ({ page }) => {
    await loadAndProcess(page);

    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#downloadJson')]);
    expect(download.suggestedFilename()).toBe('score_data_2026-06-15.json');
    const data = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));

    const dates = Object.keys(data);
    expect(dates).toHaveLength(EXPECTED.historyDays);
    expect(dates[0]).toBe('2025/02/20');
    expect(dates[dates.length - 1]).toBe('2026/06/12');

    // 未プレイのBPは "Not Played"、sha256 は含めない
    expect(data['2026/06/10']).toEqual({
        'α1 Alpha One': { clear: '6', old_bp: 'Not Played', new_bp: 20, old_score: 0, new_score: 1600 },
    });
    // ランプが変わっていない場合は "Unchanged"
    expect(data['2026/06/11']['α2 Alpha Two']).toEqual({ clear: 'Unchanged', old_bp: 50, new_bp: 40, old_score: 1000, new_score: 1000 });
});
