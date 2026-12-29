// テスト共通のフィクスチャとヘルパ
const path = require('path');
const base = require('@playwright/test');
const { NOW } = require('./fixtures/dataset.js');

const expect = base.expect;
const GENERATED_DIR = path.join(__dirname, '.generated');
const fixturePath = (name) => path.join(GENERATED_DIR, name);

// 日本語（ひらがな・カタカナ・漢字）を含むかの判定。英語表示の確認に使う
const JAPANESE = /[぀-ヿ一-鿿]/;

// page ごとの「許容するコンソールエラー」のパターン
const allowedErrorPatterns = new WeakMap();

const test = base.test.extend({
    page: async ({ page }, use) => {
        // 想定外のコンソールエラー（CSP 違反や未捕捉の例外を含む）があればテストを失敗させる
        const problems = [];
        const allowed = [];
        allowedErrorPatterns.set(page, allowed);
        page.on('console', (message) => {
            if (message.type() === 'error') problems.push(message.text());
        });
        page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

        // 「現在時刻」を固定する（ヒートマップの表示範囲とダウンロードファイル名が日付に依存するため）
        await page.clock.setFixedTime(new Date(NOW));

        // 外部フォントには接続しない
        await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
        // 難易度表は毎週自動更新されるため、テスト用の合成データに差し替える
        await page.route('**/difficulty_table_data/merged_difficulty_tables.json', (route) => route.fulfill({ path: fixturePath('merged_difficulty_tables.json') }));
        await page.route('**/raw_difficulty_table_data/*.json', (route) => {
            const fileName = path.basename(new URL(route.request().url()).pathname);
            return route.fulfill({ path: fixturePath(fileName) });
        });

        await use(page);

        const unexpected = problems.filter((text) => !allowed.some((pattern) => pattern.test(text)));
        expect(unexpected, '想定外のコンソールエラー').toEqual([]);
    },

    // 意図的にエラーを起こすテストで、許容するコンソールエラーを宣言する: allowConsoleErrors(/パターン/, ...)
    allowConsoleErrors: async ({ page }, use) => {
        await use((...patterns) => allowedErrorPatterns.get(page).push(...patterns));
    },
});

/**
 * アプリを開く。lang / dayBoundaryHour は初回アクセス時の localStorage として設定する
 * （リロード後に上書きしないよう、最初の1回だけ書き込む）
 */
async function openApp(page, { lang, dayBoundaryHour, url = '/index.html' } = {}) {
    await page.addInitScript(({ lang, dayBoundaryHour }) => {
        if (sessionStorage.getItem('__test_seeded')) return;
        sessionStorage.setItem('__test_seeded', '1');
        if (lang) localStorage.setItem('lang', lang);
        if (dayBoundaryHour !== undefined) localStorage.setItem('dayBoundaryHour', String(dayBoundaryHour));
    }, { lang, dayBoundaryHour });
    await page.goto(url);
}

/** 手動アップロードで3つのDBを読み込む。overrides で特定のファイルを差し替えられる */
async function uploadDbs(page, overrides = {}) {
    for (const name of ['score', 'scorelog', 'songdata']) {
        await page.setInputFiles(`#fileInput${name}`, fixturePath(overrides[name] || `${name}.db`));
    }
    await expect(page.locator('#processData')).toBeEnabled();
}

/** 手動選択の欄を開いて「データ処理開始」を押す */
async function startProcessing(page) {
    const manual = page.locator('#manual-upload');
    if (await manual.getAttribute('open') === null) await manual.locator('> summary').click();
    await page.click('#processData');
}

/** 更新履歴が表示されてローディングが消えるまで待つ。DB の読み込みから集計までを含むため、混んだ環境に備えて上限を長めにする */
async function waitForResults(page) {
    await expect(page.locator('#results-area [data-page-item]').first()).toBeAttached({ timeout: 15000 });
    await expect(page.locator('#loading-display')).toBeHidden();
    await expect(page.locator('#tab-buttons')).toBeVisible();
}

/** 手動で読み込んだデータを処理し、結果が表示されるまで待つ */
async function processData(page) {
    await startProcessing(page);
    await waitForResults(page);
}

/** 読み込みから処理完了までをまとめて行う */
async function loadAndProcess(page, options) {
    await openApp(page, options);
    await uploadDbs(page);
    await processData(page);
}

/** 更新履歴の、指定した日付のセクション */
function daySection(page, date) {
    return page.locator('#results-area .date-section').filter({ has: page.locator('h2.date-title', { hasText: date }) });
}

/** 要素群のテキストを、空白をまとめて取得する */
async function texts(locator) {
    return (await locator.allTextContents()).map((text) => text.replace(/\s+/g, ' ').trim());
}

module.exports = { test, expect, fixturePath, openApp, uploadDbs, startProcessing, waitForResults, processData, loadAndProcess, daySection, texts, JAPANESE };
