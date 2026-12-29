// テスト用の合成データ定義。
// 実在のプレイデータや難易度表には依存しない（難易度表は毎週自動更新されるため、テストでは差し替える）。

// テスト中の「現在時刻」。ヒートマップの表示範囲（直近13ヶ月）を固定するために使う
const NOW = '2026-06-15T12:00:00+09:00';

// beatoraja が未プレイのBPとして記録する値
const BP_NOT_PLAYED = 2147483647;

// 'YYYY-MM-DDTHH:mm:ss'（日本時間）を Unix 秒に変換する
const jst = (dateTime) => Math.floor(new Date(`${dateTime}+09:00`).getTime() / 1000);

// 番号から決定的なダミーハッシュを作る
const sha256Of = (n) => n.toString(16).padStart(2, '0').repeat(32);
const md5Of = (n) => n.toString(16).padStart(2, '0').repeat(16);

/**
 * 楽曲定義。
 * - shaInTable: 難易度表にSHA256が載っているか（載っていない曲は songdata.db から MD5 で引く）
 * - inSongdata: songdata.db に譜面があるか（無い曲は Lamp Viewer で No Chart になる）
 * - score: score.db の記録（mode 0 = LN）。無い曲は NoPlay
 */
const SONGS = [
    { id: 1, title: 'Alpha One', artist: 'Artist A', shaInTable: true, inSongdata: true,
      levels: { alpha: '1' }, site_url: 'https://example.test/song/1', url: 'https://example.test/bms/1', url_diff: 'https://example.test/diff/1',
      score: { clear: 6, epg: 500, lpg: 200, egr: 150, lgr: 50, notes: 1000, minbp: 20 },        // EX 1600 / 80.00%
      scoreCn: { clear: 8, epg: 600, lpg: 300, egr: 50, lgr: 0, notes: 1000, minbp: 0 } },       // CNモード: FullCombo
    { id: 2, title: 'Alpha Two', artist: 'Artist B', shaInTable: false, inSongdata: true,
      levels: { alpha: '2' }, url: 'https://example.test/bms/2',
      score: { clear: 4, epg: 300, lpg: 100, egr: 150, lgr: 50, notes: 800, minbp: 40 } },       // EX 1000 / 62.50%
    { id: 3, title: 'Alpha Three', artist: 'Artist C', shaInTable: false, inSongdata: false,
      levels: { alpha: '3' }, url: 'https://example.test/bms/3', url_diff: 'https://example.test/diff/3' },
    { id: 4, title: 'Shared Song', artist: 'Artist D', shaInTable: true, inSongdata: true,
      levels: { alpha: '1', beta: '10' },
      score: { clear: 5, epg: 700, lpg: 300, egr: 80, lgr: 20, notes: 1500, minbp: 10 } },       // EX 2100 / 70.00%
    { id: 5, title: 'Beta Hard', artist: 'Artist E', shaInTable: true, inSongdata: true,
      levels: { beta: '2' },
      score: { clear: 7, epg: 300, lpg: 100, egr: 80, lgr: 20, notes: 600, minbp: 5 } },         // EX 900 / 75.00%
    { id: 6, title: 'Beta Unknown', artist: 'Artist F', shaInTable: false, inSongdata: true,
      levels: { beta: '?' } },
    { id: 7, title: 'Beta First', artist: 'Artist G', shaInTable: true, inSongdata: true,
      levels: { beta: '1' },
      score: { clear: 1, epg: 20, lpg: 10, egr: 30, lgr: 10, notes: 500, minbp: 288 } },         // EX 100 / 10.00%
    { id: 8, title: 'Alpha Zero', artist: 'Artist H', shaInTable: true, inSongdata: true,
      levels: { alpha: '1' },
      score: { clear: 6, epg: 450, lpg: 250, egr: 60, lgr: 40, notes: 1200, minbp: 35 } },       // EX 1500 / 62.50%
].map((song) => ({ ...song, sha256: sha256Of(song.id), md5: md5Of(song.id) }));

// 難易度表の定義。alpha は levels で表示順を明示（数値順とは異なる順）、beta は自動ソート
const TABLES = [
    { tableFullName: 'Alpha Table', internalFileName: 'alpha', shortName: 'α', levels: ['3', '1', '2'] },
    { tableFullName: 'Beta Table', internalFileName: 'beta', shortName: 'β' },
];

// どの難易度表にも載っていない譜面（更新履歴には出ないが、更新数ヒートマップには数えられる）
const UNLISTED_SHA256 = sha256Of(200);

// 更新履歴の件数を増やしてページネーションを確認するための日数（Beta First の BP 更新のみの日）
const FILLER_DAYS = 12;

/**
 * scorelog の記録。[譜面, 日時(JST), clear, oldclear, score, oldscore, minbp, oldminbp]
 */
const SCORELOG = [
    // 2026/06/10: Alpha One を2回プレイ（Normal → Hard）。日別では「新規Hard / BP: 未プレイ → 20 / スコア 0 → 1600」に集約される
    { sha256: sha256Of(1), at: '2026-06-10T21:00:00', clear: 5, oldclear: 0, score: 1500, oldscore: 0, minbp: 30, oldminbp: BP_NOT_PLAYED },
    { sha256: sha256Of(1), at: '2026-06-10T22:00:00', clear: 6, oldclear: 5, score: 1600, oldscore: 1500, minbp: 20, oldminbp: 30 },
    // 2026/06/11 01:30: Alpha Two の BP のみ更新（日付切り替え時刻を4時にすると 06/10 扱いになる）
    { sha256: sha256Of(2), at: '2026-06-11T01:30:00', clear: 4, oldclear: 4, score: 1000, oldscore: 1000, minbp: 40, oldminbp: 50 },
    // 2026/06/12: Shared Song のスコアのみ更新
    { sha256: sha256Of(4), at: '2026-06-12T20:00:00', clear: 5, oldclear: 5, score: 2100, oldscore: 2000, minbp: 10, oldminbp: 10 },
    // 2026/06/12: Beta Hard は何も変化なし（更新履歴には出ない）
    { sha256: sha256Of(5), at: '2026-06-12T20:30:00', clear: 7, oldclear: 7, score: 900, oldscore: 900, minbp: 5, oldminbp: 5 },
    // 2026/06/12: 難易度表に無い譜面
    { sha256: UNLISTED_SHA256, at: '2026-06-12T23:00:00', clear: 2, oldclear: 1, score: 300, oldscore: 100, minbp: 80, oldminbp: 90 },
    // 2026/05/20: Beta Hard を Failed → ExHard
    { sha256: sha256Of(5), at: '2026-05-20T10:00:00', clear: 7, oldclear: 1, score: 900, oldscore: 500, minbp: 5, oldminbp: 60 },
    // 2025/06/20: 難易度表に無い譜面（ヒートマップには表示されるが、見出しの集計「直近12ヶ月」には入らない月）
    { sha256: UNLISTED_SHA256, at: '2025-06-20T12:00:00', clear: 1, oldclear: 0, score: 100, oldscore: 0, minbp: 90, oldminbp: BP_NOT_PLAYED },
    // 2025/02/20: Beta First を初プレイ（ヒートマップの表示範囲より前）
    { sha256: sha256Of(7), at: '2025-02-20T10:00:00', clear: 1, oldclear: 0, score: 100, oldscore: 0, minbp: 300, oldminbp: BP_NOT_PLAYED },
    // 2025/03/01〜03/12: Beta First の BP を毎日1ずつ更新
    ...Array.from({ length: FILLER_DAYS }, (_, i) => ({
        sha256: sha256Of(7), at: `2025-03-${String(i + 1).padStart(2, '0')}T12:00:00`,
        clear: 1, oldclear: 1, score: 100, oldscore: 100, minbp: 299 - i, oldminbp: 300 - i,
    })),
];

/**
 * score.db の player テーブル（日次の累計判定数）。打鍵数は前の行との差分で求まる。
 * [日付(JST 0:00), 累計]
 */
const PLAYER_TOTALS = [
    ['2025-02-19', 1000],   // 先頭行は差分なし
    ['2025-02-20', 1500],   // +500（表示範囲より前）
    ['2025-06-20', 2200],   // +700（ヒートマップには表示されるが、直近12ヶ月の集計には入らない）
    ['2026-05-20', 3400],   // +1200
    ['2026-06-10', 6400],   // +3000
    ['2026-06-11', 6800],   // +400
    ['2026-06-12', 8800],   // +2000
    ['2026-06-15', 8800],   // +0（プレー日数には数えない）
];

// 2人目のプレイヤー（プレイヤーの切り替えを確認するため、1人目と違う内容にする）: Alpha One の FullCombo だけ
const SECOND_PLAYER = {
    songs: [{ ...SONGS[0], score: SONGS[0].scoreCn, scoreCn: undefined }],
    scorelog: [
        { sha256: sha256Of(1), at: '2026-06-14T20:00:00', clear: 8, oldclear: 0, score: 1850, oldscore: 0, minbp: 0, oldminbp: BP_NOT_PLAYED },
    ],
};

// 上のデータから導かれる期待値。ヒートマップの表示は13ヶ月（2025/06〜2026/06）、見出しの集計は直近12ヶ月（2025/07〜2026/06）
const EXPECTED = {
    historyDays: 5 + FILLER_DAYS,                 // 06/12, 06/11, 06/10, 05/20, 03/12〜03/01, 02/20
    notesTotal: '6,600',                          // 1200 + 3000 + 400 + 2000（2025/06 の 700 は含めない）
    playDays: 4,
    progressTotal: '7',                           // 2026年5〜6月の scorelog 行数（難易度表に無い譜面も含む）
    monthlyNotes: { first: '700', may: '1,200', june: '5,400' },   // first = 2025/06
    monthlyDays: { first: 1, may: 1, june: 3 },
};

module.exports = { NOW, BP_NOT_PLAYED, SONGS, TABLES, SCORELOG, PLAYER_TOTALS, SECOND_PLAYER, UNLISTED_SHA256, FILLER_DAYS, EXPECTED, jst };
