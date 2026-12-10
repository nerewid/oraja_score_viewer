// js/template.njk を事前コンパイルして js/template.precompiled.js を生成する。
//
// ブラウザ上でテンプレートをコンパイルすると `new Function()` が使われ、CSP に 'unsafe-eval' が必要になる。
// あらかじめ JavaScript に変換しておくことで、実行時のコンパイルをなくす。
//
// 使い方: js/template.njk を編集したら `npm run build:template` を実行し、生成物も一緒にコミットする。
// （生成物が最新かどうかは tests/template.spec.js が確認する）
// コンパイルには、アプリが同梱している nunjucks（js/lib/nunjucks.min.js）をそのまま使う。

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TEMPLATE_NAME = 'template.njk';
const SOURCE_PATH = path.join(ROOT, 'js', TEMPLATE_NAME);
const OUTPUT_PATH = path.join(ROOT, 'js', 'template.precompiled.js');

const HEADER = `// このファイルは自動生成です。直接編集しないでください。
// 元ファイル: js/${TEMPLATE_NAME} / 再生成: npm run build:template
`;

function precompileTemplate() {
    const nunjucks = require(path.join(ROOT, 'js', 'lib', 'nunjucks.min.js'));
    const source = fs.readFileSync(SOURCE_PATH, 'utf8');
    return HEADER + nunjucks.precompileString(source, { name: TEMPLATE_NAME });
}

module.exports = { precompileTemplate, OUTPUT_PATH, TEMPLATE_NAME };

if (require.main === module) {
    fs.writeFileSync(OUTPUT_PATH, precompileTemplate());
    console.log(`generated ${path.relative(ROOT, OUTPUT_PATH)}`);
}
