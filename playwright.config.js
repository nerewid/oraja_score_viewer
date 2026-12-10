// E2E 回帰テストの設定。実行方法は tests/README.md を参照
const { defineConfig, devices } = require('@playwright/test');

const PORT = 8123;

module.exports = defineConfig({
    testDir: './tests',
    // 合成データから DB と難易度表 JSON を生成する
    globalSetup: require.resolve('./tests/fixtures/build-fixtures.js'),
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['github'], ['list']] : 'list',
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        // アプリは日付をローカル時刻で扱うため、実行環境に依らず日本時間で固定する
        timezoneId: 'Asia/Tokyo',
        locale: 'ja-JP',
        trace: 'retain-on-failure',
    },
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ],
    // README の開発手順と同じ静的サーバでアプリを配信する
    webServer: {
        command: `python3 -m http.server ${PORT} --bind 127.0.0.1`,
        url: `http://127.0.0.1:${PORT}/index.html`,
        reuseExistingServer: !process.env.CI,
    },
});
