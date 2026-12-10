// テスト用の静的ファイルサーバ。リポジトリのルートをそのまま配信する（GitHub Pages / `python3 -m http.server` 相当）。
// Playwright の webServer 機能は起動前にポートへ接続して空きを確認するが、WSL2 では閉じたポートへの接続が
// すぐに拒否されずタイムアウトまで待たされることがあるため、ここでは確認なしで直接 listen する。

const fs = require('fs');
const http = require('http');
const path = require('path');

const CONTENT_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.wasm': 'application/wasm',
    '.png': 'image/png',
};

/**
 * @param {string} rootDir - 配信するディレクトリ
 * @param {number} port
 * @returns {Promise<http.Server>} listen 済みのサーバ
 */
function startStaticServer(rootDir, port) {
    const server = http.createServer((request, response) => {
        const urlPath = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        const filePath = path.join(rootDir, urlPath);
        // ルートの外は配信しない
        if (filePath !== rootDir && !filePath.startsWith(rootDir + path.sep)) {
            response.writeHead(403).end('Forbidden');
            return;
        }
        fs.readFile(filePath, (error, data) => {
            if (error) {
                response.writeHead(404).end('Not found');
                return;
            }
            const contentType = CONTENT_TYPES[path.extname(filePath)] || 'application/octet-stream';
            response.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' }).end(data);
        });
    });

    return new Promise((resolve, reject) => {
        server.once('error', (error) => {
            reject(error.code === 'EADDRINUSE'
                ? new Error(`ポート ${port} が使用中です。テスト用サーバを起動できません。`)
                : error);
        });
        server.listen(port, '127.0.0.1', () => resolve(server));
    });
}

module.exports = { startStaticServer };
