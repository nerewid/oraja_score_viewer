// E2E 回帰テストの設定。実行方法は tests/README.md を参照
const { defineConfig, devices } = require('@playwright/test');

const PORT = 8123;

module.exports = defineConfig({
    testDir: './tests',
    // 合成データの生成と、アプリを配信するテスト用サーバの起動
    globalSetup: require.resolve('./tests/global-setup.js'),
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
});
