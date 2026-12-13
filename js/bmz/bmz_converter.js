/**
 * BMZ Player のデータベースから、beatoraja と同じ形の score.db / scorelog.db / songdata.db を組み立てる。
 *
 * ビューアの集計・表示は beatoraja の 4 テーブル（song / score / scorelog / player）だけを読むため、
 * BMZ 固有の読み替えはここに閉じ込め、生成した DB を beatoraja の DB と同じ経路で読み込ませる。
 *
 * - song     ← library.db の charts
 * - score    ← score.db の score_best（ノーツ数は charts.total_notes）
 * - scorelog ← beatoraja から取り込まれた imported_best_updates と、BMZ でのプレイ（score_history）の更新
 * - player   ← 取り込まれた日別累計 imported_daily_stats に、BMZ でのプレイの日別合計を足した累計
 *
 * BMZ はベータ版で DB の形が変わりうる。参照する列はこのファイルの SQL だけにする。
 */
import { applyWal } from './wal.js';

// beatoraja が未プレイの BP として記録する値
const BP_NOT_PLAYED = 2147483647;

// BMZ のクリア種別 → beatoraja のクリア番号
const CLEAR_NUMBER = {
    NoPlay: 0, Failed: 1, AssistEasy: 2, LightAssistEasy: 3, Easy: 4, Normal: 5,
    Hard: 6, ExHard: 7, FullCombo: 8, Perfect: 9, Max: 10,
};

// BMZ の LN の扱い → beatoraja の mode（0 = LN, 1 = CN, 2 = HCN）
const LN_MODE = { ForceLn: 0, ForceCn: 1, ForceHcn: 2 };

// beatoraja 0.8 系のテーブル定義（ビューアが参照する列を含む）
const SCHEMA = {
    score: 'CREATE TABLE score (sha256 TEXT NOT NULL, mode INTEGER, clear INTEGER, epg INTEGER, lpg INTEGER, egr INTEGER, lgr INTEGER, egd INTEGER, lgd INTEGER, ebd INTEGER, lbd INTEGER, epr INTEGER, lpr INTEGER, ems INTEGER, lms INTEGER, notes INTEGER, combo INTEGER, minbp INTEGER, playcount INTEGER, clearcount INTEGER, date INTEGER, PRIMARY KEY(sha256, mode))',
    player: 'CREATE TABLE player (date INTEGER, playcount INTEGER, clear INTEGER, epg INTEGER, lpg INTEGER, egr INTEGER, lgr INTEGER, egd INTEGER, lgd INTEGER, ebd INTEGER, lbd INTEGER, epr INTEGER, lpr INTEGER, ems INTEGER, lms INTEGER, playtime INTEGER, PRIMARY KEY(date))',
    scorelog: 'CREATE TABLE scorelog (sha256 TEXT NOT NULL, mode INTEGER, clear INTEGER, oldclear INTEGER, score INTEGER, oldscore INTEGER, combo INTEGER, oldcombo INTEGER, minbp INTEGER, oldminbp INTEGER, date INTEGER)',
    song: 'CREATE TABLE song (md5 TEXT NOT NULL, sha256 TEXT NOT NULL, title TEXT, artist TEXT, path TEXT, notes INTEGER, PRIMARY KEY(path))',
};

// 判定数の列（beatoraja の player / score と同じ並び）
const JUDGE_COLUMNS = ['epg', 'lpg', 'egr', 'lgr', 'egd', 'lgd', 'ebd', 'lbd', 'epr', 'lpr', 'ems', 'lms'];
// 同じ並びの BMZ の列（FAST = early, SLOW = late）
const BMZ_JUDGE_COLUMNS = ['fast_pgreat', 'slow_pgreat', 'fast_great', 'slow_great', 'fast_good', 'slow_good',
    'fast_bad', 'slow_bad', 'fast_poor', 'slow_poor', 'fast_empty_poor', 'slow_empty_poor'];

/** BMZ の DB として読めない・必要なテーブルが無い場合の例外。message はそのまま表示しない（code で翻訳する） */
export class BmzFormatError extends Error {
    constructor(code, detail) {
        super(`${code}: ${detail}`);
        this.code = code;
        this.detail = detail;
    }
}

function tableNames(db) {
    const result = db.exec("SELECT name FROM sqlite_master WHERE type = 'table'");
    return new Set(result.length > 0 ? result[0].values.map(([name]) => String(name)) : []);
}

function rows(db, sql, params = []) {
    const stmt = db.prepare(sql);
    try {
        stmt.bind(params);
        const out = [];
        while (stmt.step()) out.push(stmt.get());
        return out;
    } finally {
        stmt.free();
    }
}

function insertAll(db, sql, values) {
    const stmt = db.prepare(sql);
    try {
        for (const row of values) stmt.run(row);
    } finally {
        stmt.free();
    }
}

function openDb(SQL, label, bytes, walBytes, required) {
    let db;
    try {
        db = new SQL.Database(applyWal(bytes, walBytes).bytes);
        const names = tableNames(db);
        const missing = required.filter((name) => !names.has(name));
        if (missing.length > 0) throw new BmzFormatError('missing_table', `${label}: ${missing.join(', ')}`);
        return { db, names };
    } catch (e) {
        if (db) db.close();
        if (e instanceof BmzFormatError) throw e;
        throw new BmzFormatError('not_sqlite', label);
    }
}

// library.db の charts から、sha256 → {md5, title, artist, notes}
function readCharts(SQL, libraryBytes, libraryWal) {
    const { db } = openDb(SQL, 'library.db', libraryBytes, libraryWal, ['charts']);
    try {
        const charts = new Map();
        for (const [sha256, md5, title, subtitle, artist, notes] of rows(db,
            'SELECT sha256, md5, title, subtitle, artist, total_notes FROM charts')) {
            const key = String(sha256).toLowerCase();
            if (charts.has(key)) continue;
            const fullTitle = subtitle ? `${title} ${subtitle}` : String(title);
            charts.set(key, { md5: String(md5).toLowerCase(), title: fullTitle, artist: String(artist), notes: Number(notes) || 0 });
        }
        return charts;
    } finally {
        db.close();
    }
}

// その日の 0:00（ローカル時刻）の Unix 秒。beatoraja の player テーブルの日付と同じ基準
function localDayStart(unixSeconds) {
    const date = new Date(unixSeconds * 1000);
    return Math.floor(new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / 1000);
}

function buildSongDb(SQL, charts) {
    const db = new SQL.Database();
    db.run(SCHEMA.song);
    insertAll(db, 'INSERT INTO song (md5, sha256, title, artist, path, notes) VALUES (?,?,?,?,?,?)',
        Array.from(charts, ([sha256, chart]) => [chart.md5, sha256, chart.title, chart.artist, `bmz:${sha256}`, chart.notes]));
    return db;
}

// score_best から beatoraja の score テーブル。同じ譜面・LN の扱いに複数のルールがあれば beatoraja 判定を優先する
function buildScoreDb(SQL, scoreDb, charts) {
    const best = new Map();
    for (const row of rows(scoreDb,
        `SELECT chart_sha256, ln_policy, rule_mode, clear_type, ${BMZ_JUDGE_COLUMNS.join(', ')}, max_combo, bp,
                play_count, clear_count, played_at
           FROM score_best
          WHERE double_option = 'Off'`)) {
        const [sha256, lnPolicy, ruleMode] = row;
        const mode = LN_MODE[lnPolicy];
        if (mode === undefined) continue;
        const key = `${String(sha256).toLowerCase()}\t${mode}`;
        const current = best.get(key);
        if (current && (current.ruleMode === 'Beatoraja' || ruleMode !== 'Beatoraja')) continue;
        best.set(key, { ruleMode, mode, row });
    }

    const db = new SQL.Database();
    db.run(SCHEMA.score);
    db.run(SCHEMA.player);
    insertAll(db,
        `INSERT INTO score (sha256, mode, clear, ${JUDGE_COLUMNS.join(', ')}, notes, combo, minbp, playcount, clearcount, date)
         VALUES (?, ?, ?, ${JUDGE_COLUMNS.map(() => '?').join(', ')}, ?, ?, ?, ?, ?, ?)`,
        Array.from(best.values(), ({ mode, row }) => {
            const [sha256, , , clearType, ...rest] = row;
            const judges = rest.slice(0, JUDGE_COLUMNS.length);
            const [maxCombo, bp, playCount, clearCount, playedAt] = rest.slice(JUDGE_COLUMNS.length);
            const key = String(sha256).toLowerCase();
            const chart = charts.get(key);
            return [key, mode, CLEAR_NUMBER[clearType] ?? 0, ...judges, chart ? chart.notes : 0,
                maxCombo, bp, playCount, clearCount, playedAt];
        }));
    return db;
}

// BMZ でのプレイ（beatoraja から取り込んだ集計行とオートプレイを除く）
function localPlays(scoreDb) {
    return rows(scoreDb,
        `SELECT chart_sha256, ln_policy, played_at, clear_type, ex_score, max_combo, bp,
                old_clear_type, old_ex_score, old_max_combo, old_bp, ${BMZ_JUDGE_COLUMNS.join(', ')}
           FROM score_history
          WHERE source_kind = 'Local' AND autoplay = 0 AND double_option = 'Off'
          ORDER BY played_at, id`);
}

/**
 * scorelog: 取り込まれた beatoraja の更新履歴と、BMZ でのプレイのうちベストが更新されたもの。
 * beatoraja と同じく、ベスト（clear / score / combo は大きい方、BP は小さい方）が変わったプレイだけを記録する。
 */
function buildScorelogDb(SQL, scoreDb, names, plays) {
    const logs = [];
    if (names.has('imported_best_updates')) {
        for (const [sha256, lnPolicy, playedAt, oldClear, clear, oldEx, ex, oldCombo, combo, oldBp, bp] of rows(scoreDb,
            `SELECT target_hash, ln_policy, played_at, old_clear, new_clear, old_ex, new_ex, old_combo, new_combo, old_bp, new_bp
               FROM imported_best_updates
              WHERE target_kind = 'chart'
              ORDER BY played_at, rowid`)) {
            const mode = LN_MODE[lnPolicy];
            if (mode === undefined) continue;
            logs.push([String(sha256).toLowerCase(), mode, clear, oldClear, ex, oldEx, combo, oldCombo,
                bp ?? BP_NOT_PLAYED, oldBp ?? BP_NOT_PLAYED, playedAt]);
        }
    }
    for (const play of plays) {
        const [sha256, lnPolicy, playedAt, clearType, ex, combo, bp, oldClearType, oldEx, oldCombo, oldBp] = play;
        const mode = LN_MODE[lnPolicy];
        if (mode === undefined) continue;
        const before = {
            clear: oldClearType == null ? 0 : (CLEAR_NUMBER[oldClearType] ?? 0),
            ex: oldEx ?? 0,
            combo: oldCombo ?? 0,
            bp: oldBp ?? BP_NOT_PLAYED,
        };
        const after = {
            clear: Math.max(before.clear, CLEAR_NUMBER[clearType] ?? 0),
            ex: Math.max(before.ex, ex),
            combo: Math.max(before.combo, combo),
            bp: Math.min(before.bp, bp),
        };
        if (after.clear === before.clear && after.ex === before.ex && after.combo === before.combo && after.bp === before.bp) continue;
        logs.push([String(sha256).toLowerCase(), mode, after.clear, before.clear, after.ex, before.ex,
            after.combo, before.combo, after.bp, before.bp, playedAt]);
    }
    // ビューアは記録順（rowid）で同じ日の更新を集約するため、日時順に並べてから入れる（同時刻は元の順を保つ）
    logs.sort((a, b) => a[10] - b[10]);

    const db = new SQL.Database();
    db.run(SCHEMA.scorelog);
    insertAll(db, 'INSERT INTO scorelog (sha256, mode, clear, oldclear, score, oldscore, combo, oldcombo, minbp, oldminbp, date) VALUES (?,?,?,?,?,?,?,?,?,?,?)', logs);
    return db;
}

/**
 * player: 日別の累計判定数。取り込まれた beatoraja の累計に、BMZ でのプレイの判定数を日ごとに足し込む。
 * 行の日付は 0:00（ローカル時刻）、値はその日の終わりまでの累計（beatoraja と同じ）。
 */
function fillPlayerTable(scoreDbOut, scoreDb, names, plays) {
    const imported = new Map();
    if (names.has('imported_daily_stats')) {
        for (const [day, playCount, clearCount, seconds, ...judges] of rows(scoreDb,
            `SELECT day, plays, clears, seconds, ${JUDGE_COLUMNS.join(', ')} FROM imported_daily_stats ORDER BY day`)) {
            imported.set(day, { playCount, clearCount, seconds, judges });
        }
    }
    const daily = new Map();
    for (const play of plays) {
        const day = localDayStart(play[2]);
        const judges = play.slice(11, 11 + JUDGE_COLUMNS.length);
        const entry = daily.get(day) || { playCount: 0, clearCount: 0, judges: JUDGE_COLUMNS.map(() => 0) };
        entry.playCount += 1;
        if ((CLEAR_NUMBER[play[3]] ?? 0) > 1) entry.clearCount += 1;
        judges.forEach((value, i) => { entry.judges[i] += value || 0; });
        daily.set(day, entry);
    }

    const days = Array.from(new Set([...imported.keys(), ...daily.keys()])).sort((a, b) => a - b);
    let base = { playCount: 0, clearCount: 0, seconds: 0, judges: JUDGE_COLUMNS.map(() => 0) };
    const added = { playCount: 0, clearCount: 0, judges: JUDGE_COLUMNS.map(() => 0) };
    const values = [];
    for (const day of days) {
        if (imported.has(day)) base = imported.get(day);
        const own = daily.get(day);
        if (own) {
            added.playCount += own.playCount;
            added.clearCount += own.clearCount;
            own.judges.forEach((value, i) => { added.judges[i] += value; });
        }
        values.push([day, base.playCount + added.playCount, base.clearCount + added.clearCount,
            ...base.judges.map((value, i) => (value || 0) + added.judges[i]), base.seconds || 0]);
    }
    insertAll(scoreDbOut,
        `INSERT INTO player (date, playcount, clear, ${JUDGE_COLUMNS.join(', ')}, playtime) VALUES (?, ?, ?, ${JUDGE_COLUMNS.map(() => '?').join(', ')}, ?)`,
        values);
}

/**
 * BMZ の DB から beatoraja 形式の 3 つの DB を作る。
 * @param {object} SQL initSqlJs の結果
 * @param {{library: Uint8Array, libraryWal?: Uint8Array, score: Uint8Array, scoreWal?: Uint8Array}} input
 * @returns {{score: Uint8Array, scorelog: Uint8Array, songdata: Uint8Array, stats: object}}
 * @throws {BmzFormatError}
 */
export function convertBmz(SQL, input) {
    const charts = readCharts(SQL, input.library, input.libraryWal);
    const { db: scoreDb, names } = openDb(SQL, 'score.db', input.score, input.scoreWal, ['score_best', 'score_history']);
    const created = [];
    try {
        const plays = localPlays(scoreDb);
        const song = buildSongDb(SQL, charts);
        created.push(song);
        const score = buildScoreDb(SQL, scoreDb, charts);
        created.push(score);
        fillPlayerTable(score, scoreDb, names, plays);
        const scorelog = buildScorelogDb(SQL, scoreDb, names, plays);
        created.push(scorelog);
        return {
            score: score.export(),
            scorelog: scorelog.export(),
            songdata: song.export(),
            stats: { charts: charts.size, localPlays: plays.length },
        };
    } finally {
        scoreDb.close();
        created.forEach((db) => db.close());
    }
}
