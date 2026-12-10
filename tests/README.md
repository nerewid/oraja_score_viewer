# E2E 回帰テスト

Playwright でアプリをブラウザ上で実際に操作し、表示内容を確認するテストです。
PR と `main` への push で GitHub Actions（`.github/workflows/e2e-tests.yaml`）から自動実行されます。

## 実行方法

```bash
npm ci                              # 初回のみ
npx playwright install chromium     # 初回のみ
npm test                            # 全テスト
npx playwright test tests/score-log.spec.js   # ファイルを指定
npx playwright test --ui            # 画面を見ながら実行
```

テスト用の静的サーバ（`fixtures/static-server.js`）がポート 8123 で自動的に起動し、リポジトリのルートを配信します。

## テストデータ

実際のプレイデータや難易度表には依存しません。

- `fixtures/dataset.js` に、楽曲・スコア・プレイ記録の合成データと、そこから導かれる期待値を定義しています。
- `fixtures/build-fixtures.js` が実行のたびに、beatoraja 形式の DB（score.db / scorelog.db / songdata.db）と
  難易度表 JSON を `tests/.generated/`（git 管理外）に生成します。SQLite ファイルの生成にはアプリ同梱の sql.js を使います。
- 難易度表は毎週自動更新されるため、テスト中は合成データに差し替えています（`helpers.js`）。
- 「現在時刻」は 2026-06-15 12:00（日本時間）に固定しています。

## テストを書くときの決まり

- `helpers.js` の `test` を使うと、想定外のコンソールエラー（CSP 違反や未捕捉の例外を含む）があった時点でテストが失敗します。
  意図的にエラーを起こすテストでは、`allowConsoleErrors(/パターン/)` で許容するエラーを宣言してください。
- 期待値を変えるときは、`fixtures/dataset.js` のデータとコメントも合わせて更新してください。
