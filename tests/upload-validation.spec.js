// DB 読み込み時の検証と、処理失敗時のエラー表示・再実行
const { test, expect, fixturePath, openApp, uploadDbs, startProcessing, processData } = require('./helpers.js');
const { EXPECTED } = require('./fixtures/dataset.js');

test.describe('読み込めないファイル', () => {
    test('SQLite でないファイルは、その欄にエラーを表示して処理を開始させない', async ({ page, allowConsoleErrors }) => {
        allowConsoleErrors(/の読み込みに失敗しました/);
        await openApp(page);
        await page.setInputFiles('#fileInputscore', fixturePath('not_sqlite.db'));

        const message = page.locator('#message-score');
        await expect(message).toHaveText('読み込みに失敗しました: SQLiteデータベースとして読み込めません。');
        await expect(message).toHaveClass(/message-error/);
        await expect(page.locator('#processData')).toBeDisabled();
    });

    test('別の DB を選ぶと、足りないテーブルを示して処理を開始させない', async ({ page, allowConsoleErrors }) => {
        allowConsoleErrors(/の読み込みに失敗しました/);
        await openApp(page);
        await page.setInputFiles('#fileInputscorelog', fixturePath('scorelog.db'));
        await page.setInputFiles('#fileInputsongdata', fixturePath('songdata.db'));
        // score.db の欄に songdata.db を選ぶ
        await page.setInputFiles('#fileInputscore', fixturePath('songdata.db'));

        await expect(page.locator('#message-score')).toHaveText('読み込みに失敗しました: score, player テーブルがありません。score.db を選択しているか確認してください。');
        await expect(page.locator('#message-scorelog')).toHaveText('読み込みに成功しました。');
        await expect(page.locator('#processData')).toBeDisabled();
    });
});

test.describe('処理中のエラー', () => {
    test('中身が壊れた score.db では、エラーを表示してアップロード画面に戻り、選び直して再実行できる', async ({ page, allowConsoleErrors }) => {
        allowConsoleErrors(/notesデータ生成エラー/, /データベース処理エラー/, /データ処理エラー/);
        await openApp(page);
        await uploadDbs(page, { score: 'score_broken.db' });
        await startProcessing(page);

        // エラーが見える状態でアップロード画面に戻る（結果画面には進まない）
        await expect(page.locator('#error-display')).toBeVisible();
        await expect(page.locator('#error-message')).toContainText('no such column');
        await expect(page.locator('#upload-area')).toBeVisible();
        await expect(page.locator('#loading-display')).toBeHidden();
        await expect(page.locator('#tab-buttons')).toBeHidden();
        await expect(page.locator('#results-area')).toBeEmpty();

        await page.click('#error-close');
        await expect(page.locator('#error-display')).toBeHidden();

        // 正しいファイルを選び直せば、そのまま処理できる
        await page.setInputFiles('#fileInputscore', fixturePath('score.db'));
        await expect(page.locator('#message-score')).toHaveClass(/message-success/);
        await processData(page);
        await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);
        await expect(page.locator('#upload-area')).toBeHidden();
    });

    test('難易度表データを取得できない場合もエラーを表示し、再実行でヒートマップが二重にならない', async ({ page, allowConsoleErrors }) => {
        allowConsoleErrors(/JSON読み込みエラー/, /データ処理エラー/, /Failed to load resource/);
        await openApp(page);
        await uploadDbs(page);
        await page.route('**/difficulty_table_data/merged_difficulty_tables.json', (route) => route.fulfill({ status: 500, body: 'error' }));
        await startProcessing(page);

        await expect(page.locator('#error-display')).toBeVisible();
        await expect(page.locator('#error-message')).toHaveText('難易度表データ（merged_difficulty_tables.json）の読み込みに失敗しました。');
        await expect(page.locator('#upload-area')).toBeVisible();

        // 取得できる状態に戻して再実行（ヒートマップは1回目で描画済み）
        await page.unroute('**/difficulty_table_data/merged_difficulty_tables.json');
        await page.route('**/difficulty_table_data/merged_difficulty_tables.json', (route) => route.fulfill({ path: fixturePath('merged_difficulty_tables.json') }));
        await processData(page);
        await expect(page.locator('#results-area .date-section')).toHaveCount(EXPECTED.historyDays);
        for (const key of ['notes', 'progress']) {
            await expect(page.locator(`#cal-heatmap-${key} > svg`)).toHaveCount(1);
        }
    });
});

test('処理中は進み具合を表示し、終わると結果に切り替わる', async ({ page }) => {
    await openApp(page);
    await uploadDbs(page);
    // 難易度表の取得を止めて、処理の途中の状態を保つ
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route('**/difficulty_table_data/merged_difficulty_tables.json', async (route) => {
        await held;
        await route.fulfill({ path: fixturePath('merged_difficulty_tables.json') });
    });
    await startProcessing(page);

    await expect(page.locator('#loading-display')).toBeVisible();
    await expect(page.locator('#loading-message')).toHaveText('難易度表を読み込み中...');
    await expect(page.locator('#upload-area')).toBeHidden();
    await expect(page.locator('#tab-buttons')).toBeHidden();

    release();
    await expect(page.locator('#results-area .date-section').first()).toBeVisible();
    await expect(page.locator('#loading-display')).toBeHidden();
    await expect(page.locator('#tab-buttons')).toBeVisible();
});
