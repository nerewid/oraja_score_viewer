// 全テストの前に1回だけ実行する準備: 合成データの生成と、アプリを配信するサーバの起動
const path = require('path');
const buildFixtures = require('./fixtures/build-fixtures.js');
const { startStaticServer } = require('./fixtures/static-server.js');

module.exports = async (config) => {
    await buildFixtures();

    const baseURL = new URL(config.projects[0].use.baseURL);
    const server = await startStaticServer(path.join(__dirname, '..'), Number(baseURL.port));

    // 戻り値の関数は全テストの終了後に呼ばれる
    return () => new Promise((resolve) => server.close(resolve));
};
