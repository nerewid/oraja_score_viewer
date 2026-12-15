# oraja_score_viewer
scorelog viewer for beatoraja
- 難易度表を閲覧できます
- 日毎のランプ更新とBP更新を確認できます
- 更新履歴を曲名で絞り込み、曲ごとの更新履歴を確認できます
- 難易度表別にランプグラフを閲覧できます
- BMZ Player のデータも読み込めます（data フォルダの library.db と profiles/(プロファイル)/score.db。beatoraja から取り込んだ過去の記録も表示されます）

以下から利用できます。

https://nerewid.github.io/oraja_score_viewer/

最終機能更新日: 2026/12/11

最終難易度表情報更新日: 2026/12/15

対応している難易度表
- Satellite 難易度表
- Stella 難易度表
- 発狂難易度表
- NEW GENERATION 発狂難易度表
- 第3期Overjoy
- gachimijoy
- Solomon難易度表
- 16分乱打難易度表(仮)
- 腕ガチ難易度表
- Dystopia難易度表
- BMS現代発狂譜面寄せ集め
- δ難易度表
- 発狂DP難易度表
- DP Overjoy
- DP Satellite
- DP Stella
- AIDP難易度表 (AI Pattern)

実装予定
- 表示する難易度を選択する機能

# ローカルで実行する場合
## 難易度表を最新化してツール用にマージ

$ python3 py/fetch_tables.py

$ python3 py/merge_tables.py

## httpサーバを起動してアクセス
$ python3 -m http.server

ブラウザで http://localhost:8000/ にアクセス

---

# oraja_score_viewer (English)

Scorelog viewer for beatoraja
- Browse difficulty tables
- Check daily lamp updates and BP updates
- Filter the update history by song title and view the update history of each song
- View lamp graphs by difficulty table
- Also reads BMZ Player data (library.db and profiles/(profile)/score.db in its data folder, including the records imported from beatoraja)

Available at:

https://nerewid.github.io/oraja_score_viewer/

Last feature update: 2026/12/11

Last difficulty table update: 2026/12/15

Supported Difficulty Tables
- Satellite
- Stella
- Insane
- NEW GENERATION Insane
- Overjoy (3rd)
- gachimijoy
- Solomon
- 16分乱打
- 腕ガチ
- Dystopia
- BMS現代発狂譜面寄せ集め
- δ
- DP Insane
- DP Overjoy
- DP Satellite
- DP Stella
- AIDP (AI Pattern)

Planned Features
- Feature to select which difficulty levels to display

# Running Locally
## Update and merge difficulty tables

$ python3 py/fetch_tables.py

$ python3 py/merge_tables.py

## Start HTTP server and access
$ python3 -m http.server

Access http://localhost:8000/ in your browser
