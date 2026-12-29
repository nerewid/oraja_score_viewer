// BMZ Player のデータの読み込み。合成データは beatoraja 形式と同じ内容なので、期待値も同じ
const { test, expect, fixturePath, openApp, processData, waitForResults, daySection, texts } = require('./helpers.js');
const { EXPECTED } = require('./fixtures/dataset.js');

const BMZ = {
    library: fixturePath('bmz/data/library.db'),
    score: fixturePath('bmz/data/profiles/default/score.db'),
    scoreWal: fixturePath('bmz/data/profiles/default/score.db-wal'),
};

async function uploadBmz(page, { withWal = true } = {}) {
    await page.locator('#manual-upload > summary').click();
    await page.setInputFiles('#fileInputBmzlibrary', BMZ.library);
    await page.setInputFiles('#fileInputBmzscore', withWal ? [BMZ.score, BMZ.scoreWal] : [BMZ.score]);
    await expect(page.locator('#message-bmz')).toHaveText('BMZ Player のデータを読み込みました。');
    await expect(page.locator('#processData')).toBeEnabled();
}

test('手動アップロード: library.db と score.db（-wal 付き）から beatoraja と同じ結果になる', async ({ page }) => {
    await openApp(page);
    await uploadBmz(page);
    await expect(page.locator('#message-bmz-score')).toHaveText('score.db と score.db-wal を選択しました。');
    // beatoraja 用の欄の表示は変えない
    await expect(page.locator('#message-score')).toHaveText('');
    await processData(page);

    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);
    expect(await texts(page.locator('#results-area h2.date-title')).then((t) => t.slice(0, 4))).toEqual([
        '2026/06/12 2,000 notes', '2026/06/11 400 notes', '2026/06/10 3,000 notes', '2026/05/20 1,200 notes',
    ]);
    // BMZ でのプレイ（WAL にだけある記録）
    expect(await texts(daySection(page, '2026/06/12').locator('li.title-item'))).toEqual(['α1/β10 Shared Song Score 2,000 → 2,100 70.00%']);
    // beatoraja から取り込んだ記録
    expect(await texts(daySection(page, '2026/06/10').locator('li.title-item'))).toEqual([
        'α1 Alpha One BP Not Played → 20',
        'α1 Alpha One Score 0 → 1,600 80.00%',
    ]);

    await expect(page.locator('#cal-heatmap-notes-pre .heatmap-head-total')).toHaveText(`${EXPECTED.notesTotal} notes`);
    await expect(page.locator('#cal-heatmap-notes-pre .heatmap-head-sub')).toHaveText(`直近12ヶ月 · ${EXPECTED.playDays}日プレー`);
    await expect(page.locator('#cal-heatmap-progress-pre .heatmap-head-total')).toHaveText(`${EXPECTED.progressTotal} updates`);
});

test('手動アップロード: -wal を選ばないと、本体に書き戻されていない最近のプレイは入らない', async ({ page }) => {
    await openApp(page);
    await uploadBmz(page, { withWal: false });
    await expect(page.locator('#message-bmz-score')).toHaveText('score.db を選択しました。');
    await processData(page);
    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays - 1);
    await expect(daySection(page, '2026/06/12')).toHaveCount(0);
});

test('手動アップロード: BMZ の DB でないファイルは、理由を表示して処理を開始させない', async ({ page, allowConsoleErrors }) => {
    allowConsoleErrors(/BMZ の DB の読み込みに失敗しました/);
    await openApp(page);
    await page.locator('#manual-upload > summary').click();
    await page.setInputFiles('#fileInputBmzlibrary', BMZ.library);
    // score.db の欄に beatoraja の score.db を選ぶ
    await page.setInputFiles('#fileInputBmzscore', fixturePath('score.db'));
    await expect(page.locator('#message-bmz')).toHaveText('読み込みに失敗しました: BMZ Player のデータベースではないようです（score.db: score_best, score_history テーブルがありません）。');
    await expect(page.locator('#message-bmz')).toHaveClass(/message-error/);
    await expect(page.locator('#processData')).toBeDisabled();
});

test('Lamp Viewer でも BMZ のベスト（LN / CN）が使われ、LR2 判定の記録より beatoraja 判定が優先される', async ({ page }) => {
    await openApp(page);
    await uploadBmz(page);
    await processData(page);
    await page.click('#tab-btn-b');
    await page.selectOption('#difficulty-table-select', 'alpha');
    const segments = (level) => page.locator(`#lamp-graph-area .lamp-graph-bar[data-level="${level}"] .lamp-graph-segment`)
        .evaluateAll((elements) => elements.map((el) => [el.dataset.clearStatus, el.textContent]));
    // beatoraja 形式と同じ: Hard 2曲、Normal 1曲（Alpha One の LR2 判定の Failed は使わない）
    await expect.poll(() => segments('1')).toEqual([['6', '2'], ['5', '1']]);
    await page.check('input[name="ln-mode"][value="1"]');
    await expect.poll(() => segments('1')).toEqual([['8', '1'], ['6', '1'], ['5', '1']]);
});

// BMZ のフォルダ構成（data/ と、それを含む BMZ Player のフォルダ）をモックする
async function mockBmzFolder(page, { portable }) {
    await page.addInitScript(({ portable }) => {
        const base = '/tests/.generated/bmz/data';
        const fileHandle = (name, url) => ({
            kind: 'file', name,
            getFile: async () => new File([await (await fetch(url)).blob()], name),
        });
        const dir = (name, files, dirs) => ({
            kind: 'directory', name,
            getFileHandle: async (n) => { if (files[n]) return files[n]; throw new DOMException('not found', 'NotFoundError'); },
            getDirectoryHandle: async (n) => { if (dirs[n]) return dirs[n]; throw new DOMException('not found', 'NotFoundError'); },
            values: async function* () { yield* Object.values(dirs); yield* Object.values(files); },
        });
        const profile = (name) => dir(name, {
            'score.db': fileHandle('score.db', `${base}/profiles/default/score.db`),
            'score.db-wal': fileHandle('score.db-wal', `${base}/profiles/default/score.db-wal`),
        }, {});
        const profiles = dir('profiles', {}, { default: profile('default'), other: profile('other'), empty: dir('empty', {}, {}) });
        const data = dir('data', { 'library.db': fileHandle('library.db', `${base}/library.db`), 'config.toml': fileHandle('config.toml', `${base}/library.db`) }, { profiles });
        const root = portable ? dir('bmz-player', {}, { data }) : data;
        window.showDirectoryPicker = async () => root;
    }, { portable });
}

for (const portable of [false, true]) {
    test(`フォルダ選択: ${portable ? 'BMZ Player のフォルダ（data/ を含む）' : 'data フォルダ'}を選ぶと default プロファイルを読み込み、結果まで進む`, async ({ page }) => {
        await mockBmzFolder(page, { portable });
        await openApp(page);
        const status = page.locator('#folder-picker-status');
        await page.click('#folder-picker-btn');
        await waitForResults(page);
        await expect(status).toHaveText('「default」のデータを読み込みました。');
        await expect(page.locator('#folder-player-select option')).toHaveText(['default', 'other']);
        await expect(page.locator('#folder-player-select')).toHaveValue('0');
        await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);
    });
}
