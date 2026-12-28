// 打鍵数・更新数のヒートマップと月別サマリ
const { test, expect, loadAndProcess, texts } = require('./helpers.js');
const { EXPECTED } = require('./fixtures/dataset.js');

test('ヒートマップは13ヶ月ぶん表示し、見出しには直近12ヶ月の合計とプレー日数が出る', async ({ page }) => {
    await loadAndProcess(page);

    const notesHead = page.locator('#cal-heatmap-notes-pre');
    await expect(notesHead.locator('.heatmap-head-label')).toHaveText('打鍵数');
    await expect(notesHead.locator('.heatmap-head-total')).toHaveText(`${EXPECTED.notesTotal} notes`);
    await expect(notesHead.locator('.heatmap-head-sub')).toHaveText(`直近12ヶ月 · ${EXPECTED.playDays}日プレー`);

    // 更新数は scorelog の件数（難易度表に無い譜面や変化なしの記録も含む）。プレー日数は出さない
    const progressHead = page.locator('#cal-heatmap-progress-pre');
    await expect(progressHead.locator('.heatmap-head-label')).toHaveText('更新数');
    await expect(progressHead.locator('.heatmap-head-total')).toHaveText(`${EXPECTED.progressTotal} updates`);
    await expect(progressHead.locator('.heatmap-head-sub')).toHaveText('直近12ヶ月');

    // ヒートマップ本体は13ヶ月ぶんの月カラムを持つ SVG が1つずつ
    for (const key of ['notes', 'progress']) {
        await expect(page.locator(`#cal-heatmap-${key} > svg`)).toHaveCount(1);
        await expect(page.locator(`#cal-heatmap-${key} .ch-domain`)).toHaveCount(13);
    }
});

test('月別トグルで月ごとの合計が開閉でき、開閉状態が記憶される', async ({ page }) => {
    await loadAndProcess(page);
    const toggle = page.locator('#cal-heatmap-notes-pre .heatmap-monthly-toggle');
    const panel = page.locator('#cal-heatmap-notes-monthly');

    await expect(panel).toBeHidden();
    await expect(toggle).toHaveText('月別を表示');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await toggle.click();
    await expect(panel).toBeVisible();
    await expect(toggle).toHaveText('月別を隠す');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => localStorage.getItem('heatmapMonthly:notes'))).toBe('1');

    // 13ヶ月ぶんの棒のうち、記録があるのは先頭（2025年6月。見出しの合計には含まない）と末尾の2ヶ月（2026年5月・6月）
    const bars = await texts(panel.locator('.heatmap-bar b'));
    expect(bars).toHaveLength(13);
    expect(bars[0]).toBe(EXPECTED.monthlyNotes.first);
    expect(bars.slice(1, 11).every((value) => value === '0')).toBe(true);
    expect(bars.slice(11)).toEqual([EXPECTED.monthlyNotes.may, EXPECTED.monthlyNotes.june]);
    const days = await texts(panel.locator('.heatmap-days span'));
    expect(days[0]).toBe(`${EXPECTED.monthlyDays.first}日`);
    expect(days.slice(11)).toEqual([`${EXPECTED.monthlyDays.may}日`, `${EXPECTED.monthlyDays.june}日`]);

    await toggle.click();
    await expect(panel).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('heatmapMonthly:notes'))).toBe('0');

    // 更新数側は独立して開閉でき、プレー日数の行は持たない
    await page.click('#cal-heatmap-progress-pre .heatmap-monthly-toggle');
    const progressPanel = page.locator('#cal-heatmap-progress-monthly');
    await expect(progressPanel).toBeVisible();
    expect((await texts(progressPanel.locator('.heatmap-bar b'))).slice(11)).toEqual(['1', '6']);
    await expect(progressPanel.locator('.heatmap-days')).toHaveCount(0);
    await expect(panel).toBeHidden();
});
