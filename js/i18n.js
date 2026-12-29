import { readStorage, writeStorage } from './utils/storage.js';

const translations = {
    ja: {
        // index.html
        'app.description': 'beatoraja / BMZ Player の更新履歴・打鍵数・ランプ状況を表示します。',
        'app.table_update_date': '難易度表情報更新日：',
        'upload.howto': '利用方法',
        'upload.instruction': 'beatorajaフォルダの中にあるdbファイルを選択してください。',
        'upload.score_location': 'score.db, scorelog.dbは <span style="font-weight: bold;">beatoraja0.x.x/player/(playerName)</span> フォルダに',
        'upload.songdata_location': 'songdata.dbは <span style="font-weight: bold;">beatoraja0.x.x/</span> フォルダにあります。',
        'button.load_score': 'score.db を読み込む',
        'button.load_scorelog': 'scorelog.db を読み込む',
        'button.load_songdata': 'songdata.db を読み込む',
        'button.process': 'データ処理開始',
        'button.reselect': '別のデータを読み込む',
        'day_boundary.label': '日付の切り替え時刻',
        'day_boundary.hint': '深夜プレイをまとめたい場合に設定します（例: 4:00 → 3:59のプレイは前日扱い）',
        'day_boundary.hour_option': '{h}:00',
        // folder_picker.js
        'folder.section_desc': 'beatorajaフォルダを選ぶと score.db / scorelog.db / songdata.db を読み込み、結果を表示します。',
        'folder.pick_button': 'フォルダを選んで読み込む',
        'folder.restore_button': '前回のフォルダ（{name}）から読み込む',
        'folder.error_restore': '前回のフォルダを読み込めませんでした。フォルダを選び直してください。',
        'folder.manual_summary': '手動でファイルを個別に選択する',
        'folder.player_label': 'プレイヤー',
        'folder.loading': '読み込み中...',
        'folder.success': '「{player}」のデータを読み込みました。',
        'folder.error_generic': 'フォルダの読み込みに失敗しました。',
        'folder.error_not_beatoraja': 'beatorajaフォルダではないようです（config_sys.json が見つかりません）。BMZ Player の場合は data フォルダを選んでください。',
        'folder.error_no_songdata': 'songdata.db が見つかりませんでした。',
        'folder.error_no_player': 'player フォルダが見つかりませんでした。',
        'folder.error_no_profiles': 'score.db を含むプレイヤーフォルダが見つかりませんでした。',
        'folder.error_no_scorelog': '選択したプレイヤーに scorelog.db が見つかりませんでした。',
        'folder.error_load': 'データベースの読み込みに失敗しました: ',
        'folder.other_player_hint': ' 上の「プレイヤー」で別のプレイヤーを選べます。',
        'folder.fallback_hint': ' 下の「手動でファイルを個別に選択する」からもご利用いただけます。',
        'bmz.section_desc': 'BMZ Player の場合は data フォルダ（library.db と profiles があるフォルダ）か、BMZ Player のフォルダを選んでください。',
        'bmz.manual_title': 'BMZ Player の場合',
        'bmz.manual_desc': 'data フォルダの <span style="font-weight: bold;">library.db</span> と <span style="font-weight: bold;">profiles/(プロファイル)/score.db</span> を選んでください。同じ場所に <span style="font-weight: bold;">-wal</span> で終わるファイルがあれば、一緒に選ぶと最新のプレイまで反映されます。',
        'bmz.load_library': 'library.db を読み込む',
        'bmz.load_score': 'score.db を読み込む',
        'bmz.selected': '{file} を選択しました。',
        'bmz.selected_with_wal': '{file} と {wal} を選択しました。',
        'bmz.load_success': 'BMZ Player のデータを読み込みました。',
        'bmz.error_no_db': '.db ファイルが選ばれていません。',
        'bmz.error_not_sqlite': '{file} をSQLiteデータベースとして読み込めません。',
        'bmz.error_missing_table': 'BMZ Player のデータベースではないようです（{detail} テーブルがありません）。',
        'bmz.error_no_profiles': 'score.db を含むプロファイルフォルダ（profiles/）が見つかりませんでした。',
        'aria.file_bmz_library': 'BMZ Player の library.db を選択',
        'aria.file_bmz_score': 'BMZ Player の score.db を選択',
        'loading.processing': '処理中...',
        'loading.db_loading': 'データベースを読み込んでいます',
        'loading.db_init': 'データベースを初期化中...',
        'loading.table_loading': '難易度表を読み込み中...',
        'loading.song_prep': '楽曲データを準備中...',
        'loading.hash_mapping': 'ハッシュマッピングを作成中...',
        'loading.score_search': 'スコアを検索中...',
        'loading.json_create': 'JSONデータを作成中...',
        'loading.html_gen': 'HTMLを生成中...',
        'loading.display': '画面を表示中...',
        'error.title': 'エラーが発生しました',
        'error.details': '詳細情報を表示',
        'button.close': '閉じる',
        'link.details': '本ツールの詳細、対応している難易度表については',
        'link.here': 'こちら。',
        'link.table_viewer': '難易度表を閲覧する',
        'message.load_success': '読み込みに成功しました。',
        'message.load_failed': '読み込みに失敗しました: ',
        'message.not_sqlite': 'SQLiteデータベースとして読み込めません。',
        'message.missing_table': '{table} テーブルがありません。{file} を選択しているか確認してください。',
        'alert.missing_db': 'score.db / scorelog.db / songdata.db のいずれかが不足しています。',
        'error.tables_load_failed': '難易度表データ（merged_difficulty_tables.json）の読み込みに失敗しました。',
        'error.tables_invalid': '難易度表データ（merged_difficulty_tables.json）の形式が不正です。',
        'song.unknown_title': '不明',
        'pagination.info': '{start}-{end} / {total}日',
        // aria-label（スクリーンリーダー向け）
        'aria.player_select': 'プレイヤーを選択',
        'aria.day_boundary': '日付の切り替え時刻',
        'aria.file_score': 'score.dbファイルを選択',
        'aria.file_scorelog': 'scorelog.dbファイルを選択',
        'aria.file_songdata': 'songdata.dbファイルを選択',
        'aria.viewer_tabs': 'ビューワー切替',
        'aria.table_select': '難易度表を選択',
        'aria.ln_mode': 'LNモード選択',
        'aria.lamp_graph': 'ランプ分布グラフ',
        'alert.process_error': 'データ処理中にエラーが発生しました。ファイルが正しいか確認してください。',
        // lamp_graph_generator.js
        'lamp.select_table': '難易度表を選択してください',
        'lamp.loading': '読み込み中...',
        'lamp.no_data': '表示するデータがありません。',
        'lamp.no_songs': '該当する楽曲が見つかりません。',
        'lamp.load_score_first': 'score.db を先に読み込んでください。',
        'lamp.song_list_error': '曲リストの表示に失敗しました。',
        'lamp.table_load_error': '難易度表読込エラー',
        'lamp.sql_not_ready': 'データベースライブラリが初期化されていません。',
        'lamp.invalid_song_data': "読み込んだJSONに 'songs' 配列が含まれていません ({file}.json)",
        'lamp.process_error': 'データの処理中にエラーが発生しました: ',
        'lamp.song_count': '{count}曲',
        'lamp.table.title': '譜面名',
        'lamp.table.bp': 'BP',
        'lamp.table.notes': 'Notes',
        'lamp.table.exscore': 'EXスコア',
        'lamp.table.rate': 'スコアレート',
        // heatmap_generator.js
        'heatmap.notes': '打鍵数',
        'heatmap.progress': '更新数',
        'heatmap.unit_notes': 'notes',
        'heatmap.unit_updates': 'updates',
        'heatmap.range': '直近{months}ヶ月',
        'heatmap.play_days': '{days}日プレー',
        'heatmap.show_monthly': '月別を表示',
        'heatmap.hide_monthly': '月別を隠す',
        'heatmap.day_suffix': '日',
        // table_viewer.html
        'table_viewer.title': '各BMS難易度表を閲覧する',
        'table_viewer.back': 'メインページに戻る',
        'table_viewer.select_label': '難易度表を選択',
        'table_viewer.select_placeholder': '-- 難易度表を選択してください --',
        'table_viewer.loading': '難易度表を読み込み中...',
        'table_viewer.stats': '総曲数: {count}曲 / レベル数: {levels}',
        'table_viewer.page_title': '各BMS難易度表を閲覧する - oraja_score_viewer',
        'table_viewer.error_list_load': '難易度表一覧の読み込みに失敗しました: ',
        'table_viewer.error_list_format': '予期しない形式の難易度表一覧データです',
        'table_viewer.error_config_missing': '難易度表の設定が見つかりません',
        'table_viewer.error_data_format': '難易度表データの形式が不正です',
        'table_viewer.error_display': '難易度表の表示に失敗しました: ',
        // template.njk
        'template.history': '更新履歴',
        'template.download_json': 'JSONダウンロード',
        'template.bp_only': 'BP更新のみ',
        'template.new_clear': '新規',
        'template.days_per_page': '日/ページ',
        'template.score_update': 'スコア更新',
        // song_history.js（曲名検索・曲ごとの履歴）
        'search.placeholder': '曲名で絞り込み',
        'search.matches': '該当: {count}曲',
        'search.no_match': '該当する曲がありません。',
        'history.show': 'この曲の更新履歴を表示',
        'history.col_date': '日付',
        'history.col_lamp': 'ランプ',
        'history.col_bp': 'BP',
        'history.col_score': 'スコア',
        'history.col_rate': 'スコアレート',
    },
    en: {
        // index.html
        'app.description': 'Shows update history, notes played, and lamp status for beatoraja / BMZ Player.',
        'app.table_update_date': 'Difficulty table updated: ',
        'upload.howto': 'How to Use',
        'upload.instruction': 'Select the db files from your beatoraja folder.',
        'upload.score_location': 'score.db and scorelog.db are in <span style="font-weight: bold;">beatoraja0.x.x/player/(playerName)</span> folder',
        'upload.songdata_location': 'songdata.db is in <span style="font-weight: bold;">beatoraja0.x.x/</span> folder.',
        'button.load_score': 'Load score.db',
        'button.load_scorelog': 'Load scorelog.db',
        'button.load_songdata': 'Load songdata.db',
        'button.process': 'Start Processing',
        'button.reselect': 'Load different data',
        'day_boundary.label': 'Day boundary time',
        'day_boundary.hint': 'Use this to group late-night play sessions (e.g. 4:00 → a play at 3:59 counts as the previous day).',
        'day_boundary.hour_option': '{h}:00',
        // folder_picker.js
        'folder.section_desc': 'Select your beatoraja folder to load score.db / scorelog.db / songdata.db and show the results.',
        'folder.pick_button': 'Select a folder to load',
        'folder.restore_button': 'Load from previous folder ({name})',
        'folder.error_restore': 'Could not load the previous folder. Please select it again.',
        'folder.manual_summary': 'Select files manually instead',
        'folder.player_label': 'Player',
        'folder.loading': 'Loading...',
        'folder.success': 'Loaded data for "{player}".',
        'folder.error_generic': 'Failed to read the folder.',
        'folder.error_not_beatoraja': 'This does not look like a beatoraja folder (config_sys.json not found). For BMZ Player, select its data folder.',
        'folder.error_no_songdata': 'songdata.db could not be found.',
        'folder.error_no_player': 'The player folder could not be found.',
        'folder.error_no_profiles': 'No player folder containing score.db was found.',
        'folder.error_no_scorelog': 'scorelog.db was not found for the selected player.',
        'folder.error_load': 'Failed to load database: ',
        'folder.other_player_hint': ' You can choose another player from "Player" above.',
        'folder.fallback_hint': ' You can also use "Select files manually instead" below.',
        'bmz.section_desc': 'For BMZ Player, select its data folder (the one with library.db and profiles) or the BMZ Player folder.',
        'bmz.manual_title': 'For BMZ Player',
        'bmz.manual_desc': 'Select <span style="font-weight: bold;">library.db</span> and <span style="font-weight: bold;">profiles/(profile)/score.db</span> in the data folder. If a file ending in <span style="font-weight: bold;">-wal</span> is next to them, select it too so that your latest plays are included.',
        'bmz.load_library': 'Load library.db',
        'bmz.load_score': 'Load score.db',
        'bmz.selected': 'Selected {file}.',
        'bmz.selected_with_wal': 'Selected {file} and {wal}.',
        'bmz.load_success': 'Loaded BMZ Player data.',
        'bmz.error_no_db': 'No .db file was selected.',
        'bmz.error_not_sqlite': '{file} cannot be read as an SQLite database.',
        'bmz.error_missing_table': 'This does not look like a BMZ Player database ({detail} table not found).',
        'bmz.error_no_profiles': 'No profile folder (profiles/) containing score.db was found.',
        'aria.file_bmz_library': 'Select BMZ Player library.db',
        'aria.file_bmz_score': 'Select BMZ Player score.db',
        'loading.processing': 'Processing...',
        'loading.db_loading': 'Loading database',
        'loading.db_init': 'Initializing database...',
        'loading.table_loading': 'Loading difficulty tables...',
        'loading.song_prep': 'Preparing song data...',
        'loading.hash_mapping': 'Creating hash mapping...',
        'loading.score_search': 'Searching scores...',
        'loading.json_create': 'Creating JSON data...',
        'loading.html_gen': 'Generating HTML...',
        'loading.display': 'Displaying results...',
        'error.title': 'An error occurred',
        'error.details': 'Show details',
        'button.close': 'Close',
        'link.details': 'For details and supported difficulty tables, see ',
        'link.here': 'here.',
        'link.table_viewer': 'Browse difficulty tables',
        'message.load_success': 'Loaded successfully.',
        'message.load_failed': 'Failed to load: ',
        'message.not_sqlite': 'This file is not a SQLite database.',
        'message.missing_table': 'Missing table: {table}. Please make sure you selected {file}.',
        'alert.missing_db': 'One of score.db / scorelog.db / songdata.db is missing.',
        'error.tables_load_failed': 'Failed to load difficulty table data (merged_difficulty_tables.json).',
        'error.tables_invalid': 'Difficulty table data (merged_difficulty_tables.json) has an invalid format.',
        'song.unknown_title': 'Unknown',
        'pagination.info': '{start}-{end} / {total} days',
        // aria-label (for screen readers)
        'aria.player_select': 'Select player',
        'aria.day_boundary': 'Day boundary time',
        'aria.file_score': 'Select score.db file',
        'aria.file_scorelog': 'Select scorelog.db file',
        'aria.file_songdata': 'Select songdata.db file',
        'aria.viewer_tabs': 'Switch viewer',
        'aria.table_select': 'Select difficulty table',
        'aria.ln_mode': 'LN mode',
        'aria.lamp_graph': 'Lamp distribution graph',
        'alert.process_error': 'An error occurred during processing. Please check if the files are correct.',
        // lamp_graph_generator.js
        'lamp.select_table': 'Select a difficulty table',
        'lamp.loading': 'Loading...',
        'lamp.no_data': 'No data to display.',
        'lamp.no_songs': 'No matching songs found.',
        'lamp.load_score_first': 'Please load score.db first.',
        'lamp.song_list_error': 'Failed to display song list.',
        'lamp.table_load_error': 'Table load error',
        'lamp.sql_not_ready': 'The database library is not initialized.',
        'lamp.invalid_song_data': "The loaded JSON does not contain a 'songs' array ({file}.json)",
        'lamp.process_error': 'An error occurred while processing data: ',
        'lamp.song_count': '{count} songs',
        'lamp.table.title': 'Title',
        'lamp.table.bp': 'BP',
        'lamp.table.notes': 'Notes',
        'lamp.table.exscore': 'EX Score',
        'lamp.table.rate': 'Score Rate',
        // heatmap_generator.js
        'heatmap.notes': 'Notes',
        'heatmap.progress': 'Progress',
        'heatmap.unit_notes': 'notes',
        'heatmap.unit_updates': 'updates',
        'heatmap.range': 'Last {months} months',
        'heatmap.play_days': '{days} days played',
        'heatmap.show_monthly': 'Show monthly',
        'heatmap.hide_monthly': 'Hide monthly',
        'heatmap.day_suffix': 'd',
        // table_viewer.html
        'table_viewer.title': 'Browse BMS Difficulty Tables',
        'table_viewer.back': 'Back to main page',
        'table_viewer.select_label': 'Select table',
        'table_viewer.select_placeholder': '-- Select a difficulty table --',
        'table_viewer.loading': 'Loading difficulty table...',
        'table_viewer.stats': 'Total songs: {count} / Levels: {levels}',
        'table_viewer.page_title': 'Browse BMS Difficulty Tables - oraja_score_viewer',
        'table_viewer.error_list_load': 'Failed to load the difficulty table list: ',
        'table_viewer.error_list_format': 'Unexpected format in the difficulty table list.',
        'table_viewer.error_config_missing': 'Difficulty table settings were not found.',
        'table_viewer.error_data_format': 'The difficulty table data has an invalid format.',
        'table_viewer.error_display': 'Failed to display the difficulty table: ',
        // template.njk
        'template.history': 'Update History',
        'template.download_json': 'Download JSON',
        'template.bp_only': 'BP Updates Only',
        'template.new_clear': 'New ',
        'template.days_per_page': ' days/page',
        'template.score_update': 'Score Update',
        // song_history.js (song search / per-song history)
        'search.placeholder': 'Filter by song title',
        'search.matches': 'Songs matched: {count}',
        'search.no_match': 'No matching songs.',
        'history.show': 'Show update history of this song',
        'history.col_date': 'Date',
        'history.col_lamp': 'Lamp',
        'history.col_bp': 'BP',
        'history.col_score': 'Score',
        'history.col_rate': 'Score Rate',
    }
};

let currentLang = readStorage('lang') || 'ja';

// 翻訳テキストを取得
export function t(key, params = {}) {
    let text = translations[currentLang][key] || translations['ja'][key] || key;
    // パラメータ置換 ({count}, {levels}など)
    Object.keys(params).forEach(param => {
        text = text.replace(`{${param}}`, params[param]);
    });
    return text;
}

// 言語を設定
export function setLang(lang) {
    currentLang = lang;
    writeStorage('lang', lang);
    // HTMLのlang属性も更新
    document.documentElement.lang = lang;
}

// 現在の言語を取得
export function getLang() {
    return currentLang;
}

// HTML要素に翻訳を適用
export function applyTranslations() {
    // 保存済みの言語で開いた場合も、HTMLのlang属性を現在の言語に合わせる
    document.documentElement.lang = currentLang;
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        const translation = t(key);
        if (el.hasAttribute('data-i18n-html')) {
            el.innerHTML = translation;
        } else {
            el.textContent = translation;
        }
    });
    // title属性の翻訳（ツールチップ用）
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
        el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
    });
    // aria-label属性の翻訳（スクリーンリーダー用）
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
        el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria-label')));
    });
    // JSで動的生成された要素（セレクトのoption等）にも再翻訳を通知
    document.dispatchEvent(new CustomEvent('translations-applied'));
}
