// フォルダ選択（File System Access API）による読み込み
const { test, expect, openApp, processData } = require('./helpers.js');
const { EXPECTED } = require('./fixtures/dataset.js');

// showDirectoryPicker はネイティブダイアログのため、テストでは差し替える。
// ここでは plain object のモック（IndexedDB には保存できない）で、読み込みロジックだけを確認する
async function mockDirectoryPicker(page) {
    await page.addInitScript(() => {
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
        const profile = (name) => dir(name, {
            'score.db': fileHandle('score.db', `${base}/score.db`),
            'scorelog.db': fileHandle('scorelog.db', `${base}/scorelog.db`),
        }, {});
        const config = {
            kind: 'file', name: 'config_sys.json',
            getFile: async () => new File([JSON.stringify({ songpath: 'songdata.db', playerpath: 'player', playername: 'player2' })], 'config_sys.json'),
        };
        const player = dir('player', {}, { player1: profile('player1'), player2: profile('player2'), empty: dir('empty', {}, {}) });
        const root = dir('beatoraja', { 'config_sys.json': config, 'songdata.db': fileHandle('songdata.db', `${base}/songdata.db`) }, { player });
        window.showDirectoryPicker = async () => root;
    });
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

test('フォルダを選ぶと、設定ファイルのプレイヤーを自動で選んで3つのDBを読み込む', async ({ page }) => {
    await mockDirectoryPicker(page);
    await openApp(page);
    const status = page.locator('#folder-picker-status');
    const select = page.locator('#folder-player-select');

    await expect(page.locator('#folder-picker-section')).toBeVisible();
    await page.click('#folder-picker-btn');
    await expect(status).toHaveText('「player2」のデータを読み込みました。');
    await expect(status).toHaveClass(/message-success/);

    // score.db を持つフォルダだけが候補になり、config_sys.json の playername が選ばれる
    await expect(select.locator('option')).toHaveText(['player1', 'player2']);
    await expect(select).toHaveValue('1');
    await expect(page.locator('#processData')).toBeEnabled();

    // プレイヤーを切り替えると読み込み直し、次回の自動選択用に記憶する
    await select.selectOption({ label: 'player1' });
    await expect(status).toHaveText('「player1」のデータを読み込みました。');
    expect(await page.evaluate(() => localStorage.getItem('folder_picker.last_player'))).toBe('player1');

    await processData(page);
    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);

    // リロード後は、前回読み込んだプレイヤーが優先される
    await page.reload();
    await page.click('#folder-picker-btn');
    await expect(status).toHaveText('「player1」のデータを読み込みました。');
    await expect(select).toHaveValue('0');
});

test('読み込んだフォルダを記憶し、次回は「前回のフォルダから読み込む」で再読み込みできる', async ({ page }) => {
    await useOpfsAsBeatorajaFolder(page);
    await openApp(page);
    await buildOpfsFolder(page);
    const status = page.locator('#folder-picker-status');
    const restoreButton = page.locator('#folder-restore-btn');

    await expect(restoreButton).toBeHidden();
    await page.click('#folder-picker-btn');
    await expect(status).toHaveText('「opfsplayer」のデータを読み込みました。');
    // 候補が1人でも、誰を読み込んだか分かるようセレクトは表示する（操作は不可）
    await expect(page.locator('#folder-player-select')).toBeVisible();
    await expect(page.locator('#folder-player-select')).toBeDisabled();
    await expect(restoreButton).toBeVisible();

    await page.reload();
    await expect(restoreButton).toBeVisible();
    await expect(page.locator('#processData')).toBeDisabled();
    await restoreButton.click();
    await expect(status).toHaveText('「opfsplayer」のデータを読み込みました。');
    await processData(page);
    await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);
});

test('記憶したフォルダが beatoraja フォルダでなくなっていたら、記憶を破棄して選び直しを促す', async ({ page }) => {
    await useOpfsAsBeatorajaFolder(page);
    await openApp(page);
    await buildOpfsFolder(page);
    const status = page.locator('#folder-picker-status');
    const restoreButton = page.locator('#folder-restore-btn');

    await page.click('#folder-picker-btn');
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
