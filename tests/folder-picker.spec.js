// フォルダ選択（File System Access API）による読み込み
const { test, expect, openApp, waitForResults, daySection, texts } = require('./helpers.js');
const { EXPECTED } = require('./fixtures/dataset.js');

// showDirectoryPicker はネイティブダイアログのため、テストでは差し替える。
// ここでは plain object のモック（IndexedDB には保存できない）で、読み込みロジックだけを確認する。
// player1 は2人目のデータ（SECOND_PLAYER）、player2 は通常のデータ、nolog は scorelog.db が無い
async function mockDirectoryPicker(page, { playername = 'player2', withNoLog = false } = {}) {
    await page.addInitScript(({ playername, withNoLog }) => {
        const base = '/tests/.generated';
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
        const profile = (name, suffix = '') => dir(name, {
            'score.db': fileHandle('score.db', `${base}/score${suffix}.db`),
            'scorelog.db': fileHandle('scorelog.db', `${base}/scorelog${suffix}.db`),
        }, {});
        const config = {
            kind: 'file', name: 'config_sys.json',
            getFile: async () => new File([JSON.stringify({ songpath: 'songdata.db', playerpath: 'player', playername })], 'config_sys.json'),
        };
        const players = { player1: profile('player1', '_second'), player2: profile('player2'), empty: dir('empty', {}, {}) };
        if (withNoLog) players.nolog = dir('nolog', { 'score.db': fileHandle('score.db', `${base}/score.db`) }, {});
        const player = dir('player', {}, players);
        const root = dir('beatoraja', { 'config_sys.json': config, 'songdata.db': fileHandle('songdata.db', `${base}/songdata.db`) }, { player });
        window.showDirectoryPicker = async () => root;
    }, { playername, withNoLog });
}

// OPFS（本物の FileSystemDirectoryHandle）に beatoraja のフォルダ構成を作り、それを選択結果として返す。
// ハンドルを IndexedDB に保存できるので「前回のフォルダから読み込む」まで確認できる
async function useOpfsAsBeatorajaFolder(page) {
    await page.addInitScript(() => {
        window.showDirectoryPicker = async () => navigator.storage.getDirectory();
    });
}

async function buildOpfsFolder(page) {
    await page.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const write = async (dir, name, data) => {
            const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
            await writable.write(data);
            await writable.close();
        };
        const blob = async (name) => (await fetch(`/tests/.generated/${name}`)).blob();
        // songpath は Windows 形式の相対パスでも解決できること
        await write(root, 'config_sys.json', JSON.stringify({ songpath: '.\\songdata.db', playerpath: 'player', playername: 'opfsplayer' }));
        await write(root, 'songdata.db', await blob('songdata.db'));
        const profile = await (await root.getDirectoryHandle('player', { create: true })).getDirectoryHandle('opfsplayer', { create: true });
        await write(profile, 'score.db', await blob('score.db'));
        await write(profile, 'scorelog.db', await blob('scorelog.db'));
    });
}

test('フォルダを選ぶと、設定ファイルのプレイヤーを自動で選び、ボタンを押さなくても結果まで進む', async ({ page }) => {
    await mockDirectoryPicker(page);
    await openApp(page);
    const select = page.locator('#folder-player-select');

    // 開いただけでは読み込まない。結果画面用の設定も出さない
    await expect(page.locator('#folder-picker-section')).toBeVisible();
    await expect(page.locator('#data-settings')).toBeHidden();
    await expect(page.locator('#processData')).toBeDisabled();

    await page.click('#folder-picker-btn');
    await waitForResults(page);
    await expect(page.locator('#upload-area')).toBeHidden();
    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);

    // score.db を持つフォルダだけが候補になり、config_sys.json の playername が選ばれる
    await expect(select).toBeVisible();
    await expect(select.locator('option')).toHaveText(['player1', 'player2']);
    await expect(select).toHaveValue('1');

    // 選び直しは、読み込み前の画面に戻る
    await page.click('#reselect-data');
    await expect(page.locator('#upload-area')).toBeVisible();
    await expect(page.locator('#tab-buttons')).toBeHidden();
    await expect(page.locator('#processData')).toBeDisabled();
});

test('結果画面でプレイヤーを変えると、更新履歴・ヒートマップ・Lamp Viewer がその人のデータになる', async ({ page }) => {
    await mockDirectoryPicker(page);
    await openApp(page);
    await page.click('#folder-picker-btn');
    await waitForResults(page);
    const select = page.locator('#folder-player-select');
    const segments = () => page.locator('#lamp-graph-area .lamp-graph-bar[data-level="1"] .lamp-graph-segment')
        .evaluateAll((elements) => elements.map((el) => [el.dataset.clearStatus, el.textContent]));

    // Lamp Viewer で曲リストまで開いておく
    await page.click('#tab-btn-b');
    await expect(page.locator('#difficulty-table-select option')).toHaveCount(3);
    await page.selectOption('#difficulty-table-select', 'alpha');
    await expect.poll(segments).toEqual([['6', '2'], ['5', '1']]);
    await page.click('#lamp-graph-area .lamp-graph-bar[data-level="1"] .lamp-graph-segment[data-clear-status="6"]');
    await expect(page.locator('#song-list-area table')).toBeVisible();

    await select.selectOption({ label: 'player1' });
    await waitForResults(page);

    // 開いていたタブと選択中の難易度表を保ったまま、ランプだけが新しい人のものになる
    await expect(page.locator('#tabB')).toBeVisible();
    await expect(page.locator('#tabA')).toBeHidden();
    await expect(page.locator('#difficulty-table-select')).toHaveValue('alpha');
    await expect.poll(segments).toEqual([['8', '1'], ['0', '2']]);   // Alpha One だけ FullCombo、他は NoPlay
    await expect(page.locator('#song-list-area')).toBeEmpty();

    await page.click('#tab-btn-a');
    expect(await texts(page.locator('#results-area h2.date-title'))).toEqual(['2026/06/14']);
    expect(await texts(daySection(page, '2026/06/14').locator('h3'))).toEqual(['新規FullCombo', 'スコア更新']);
    await expect(page.locator('#cal-heatmap-progress-pre .heatmap-head-total')).toHaveText('1 updates');
    for (const key of ['notes', 'progress']) {
        await expect(page.locator(`#cal-heatmap-${key} > svg`)).toHaveCount(1);
    }

    // 選んだ人を記憶し、次に同じフォルダを読み込んだときに優先する
    expect(await page.evaluate(() => localStorage.getItem('folder_picker.last_player'))).toBe('player1');
    await page.reload();
    await page.click('#folder-picker-btn');
    await waitForResults(page);
    await expect(select).toHaveValue('0');
});

test('自動で選ばれたプレイヤーを読み込めないときは、別のプレイヤーを選んで続けられる', async ({ page }) => {
    await mockDirectoryPicker(page, { playername: 'nolog', withNoLog: true });
    await openApp(page);
    await page.click('#folder-picker-btn');

    await expect(page.locator('#folder-picker-status')).toHaveText('選択したプレイヤーに scorelog.db が見つかりませんでした。 上の「プレイヤー」で別のプレイヤーを選べます。');
    await expect(page.locator('#upload-area')).toBeVisible();
    await expect(page.locator('#loading-display')).toBeHidden();
    await expect(page.locator('#day-boundary-select')).toBeHidden();

    await page.locator('#folder-player-select').selectOption({ label: 'player2' });
    await waitForResults(page);
    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);
});

test('読み込んだフォルダを記憶し、次回は「前回のフォルダから読み込む」で再読み込みできる', async ({ page }) => {
    await useOpfsAsBeatorajaFolder(page);
    await openApp(page);
    await buildOpfsFolder(page);
    const status = page.locator('#folder-picker-status');
    const restoreButton = page.locator('#folder-restore-btn');

    await expect(restoreButton).toBeHidden();
    await expect(page.locator('#folder-picker-btn')).toHaveClass(/btn-primary/);
    await page.click('#folder-picker-btn');
    await waitForResults(page);
    await expect(status).toHaveText('「opfsplayer」のデータを読み込みました。');
    // 候補が1人でも、誰を読み込んだか分かるようセレクトは表示する（操作は不可）
    await expect(page.locator('#folder-player-select')).toBeVisible();
    await expect(page.locator('#folder-player-select')).toBeDisabled();

    // 前回のフォルダがあっても、押すまでは読み込まない。目立たせるボタンはこちらに移る
    await page.reload();
    await expect(restoreButton).toBeVisible();
    await expect(restoreButton).toHaveClass(/btn-primary/);
    await expect(page.locator('.btn-primary:visible')).toHaveCount(1);
    await expect(page.locator('#processData')).toBeDisabled();
    await expect(page.locator('#upload-area')).toBeVisible();
    await restoreButton.click();
    await waitForResults(page);
    await expect(status).toHaveText('「opfsplayer」のデータを読み込みました。');
    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);
});

test('記憶したフォルダが beatoraja フォルダでなくなっていたら、記憶を破棄して選び直しを促す', async ({ page }) => {
    await useOpfsAsBeatorajaFolder(page);
    await openApp(page);
    await buildOpfsFolder(page);
    const status = page.locator('#folder-picker-status');
    const restoreButton = page.locator('#folder-restore-btn');

    await page.click('#folder-picker-btn');
    await waitForResults(page);
    await expect(status).toHaveClass(/message-success/);

    await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('config_sys.json'));
    await page.reload();
    await restoreButton.click();
    await expect(status).toHaveText('前回のフォルダを読み込めませんでした。フォルダを選び直してください。 下の「手動でファイルを個別に選択する」からもご利用いただけます。');
    await expect(status).toHaveClass(/message-error/);
    await expect(restoreButton).toBeHidden();

    // 記憶は破棄されているので、リロードしても復元ボタンは出ない
    await page.reload();
    await expect(page.locator('#folder-picker-btn')).toBeVisible();
    await expect(restoreButton).toBeHidden();

    // 通常のフォルダ選択でも、beatoraja フォルダでなければエラーになる
    await page.click('#folder-picker-btn');
    await expect(status).toContainText('beatorajaフォルダではないようです');
});
