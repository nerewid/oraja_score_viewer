// 更新履歴テンプレートの事前コンパイルと CSP
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { precompileTemplate, OUTPUT_PATH } = require('../scripts/precompile-template.js');

test('事前コンパイル済みテンプレートが最新である（古い場合は npm run build:template を実行）', () => {
    expect(fs.readFileSync(OUTPUT_PATH, 'utf8')).toBe(precompileTemplate());
});

test("CSP で 'unsafe-eval' を許可していない", () => {
    // テンプレートを実行時にコンパイルしない限り不要。実際に違反が無いことは、他のテストがコンソールエラーとして検出する
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("'unsafe-eval'");
});
