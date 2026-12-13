// 合成データ（dataset.js）から、BMZ Player 形式の DB を tests/.generated/bmz/ に生成する。
// beatoraja 形式と同じ内容になるように作るため、BMZ 経路のテストは beatoraja と同じ期待値（EXPECTED）を使える。
//
// - 2026/06/12 の記録は「BMZ でのプレイ」（score_history）として、WAL（score.db-wal）にだけ書く。
//   それ以前は「beatoraja から取り込んだ記録」（imported_best_updates / imported_daily_stats）として本体に書く。
// - WAL を作るため、sql.js（メモリ上の DB）ではなく Node 同梱の SQLite（node:sqlite）を使う。
//
// 生成物（data/ は BMZ のデータフォルダ、portable/ は data/ を含む BMZ Player のフォルダを模す）
//   bmz/data/library.db
//   bmz/data/profiles/default/score.db, score.db-wal

const fs = require('fs');
const path = require('path');
const { SONGS, SCORELOG, PLAYER_TOTALS, BP_NOT_PLAYED, jst } = require('./dataset.js');

const OUT_DIR = path.join(__dirname, '..', '.generated', 'bmz');

const CLEAR_TYPE = ['NoPlay', 'Failed', 'AssistEasy', 'LightAssistEasy', 'Easy', 'Normal', 'Hard', 'ExHard', 'FullCombo', 'Perfect', 'Max'];
const JUDGES = ['fast_pgreat', 'slow_pgreat', 'fast_great', 'slow_great', 'fast_good', 'slow_good',
    'fast_bad', 'slow_bad', 'fast_poor', 'slow_poor', 'fast_empty_poor', 'slow_empty_poor'];

// BMZ でのプレイにする日（この日の scorelog は score_history として WAL に書く）
const BMZ_DAY = '2026-06-12';

// BMZ でのプレイの判定数。06/12 の player の増分（2000）と、各プレイの EX スコアに合わせてある
const LOCAL_JUDGES = {
    [SONGS[3].sha256]: { fast_pgreat: 700, slow_pgreat: 300, fast_great: 80, slow_great: 20 },          // Shared Song: EX 2100
    [SONGS[4].sha256]: { fast_pgreat: 300, slow_pgreat: 100, fast_great: 80, slow_great: 20 },          // Beta Hard: EX 900
    default: { fast_pgreat: 50, slow_pgreat: 50, fast_great: 60, slow_great: 40, fast_good: 120, slow_good: 80 }, // 難易度表に無い譜面: EX 300
};

function run(db, sql, rows) {
    const stmt = db.prepare(sql);
    rows.forEach((row) => stmt.run(...row));
}

function buildLibrary(DatabaseSync, file) {
    const db = new DatabaseSync(file);
    db.exec('CREATE TABLE charts (id INTEGER PRIMARY KEY, sha256 TEXT NOT NULL, md5 TEXT NOT NULL, title TEXT NOT NULL, subtitle TEXT NOT NULL, artist TEXT NOT NULL, total_notes INTEGER NOT NULL)');
    run(db, 'INSERT INTO charts (sha256, md5, title, subtitle, artist, total_notes) VALUES (?,?,?,?,?,?)',
        SONGS.filter((song) => song.inSongdata).map((song) => [song.sha256, song.md5, song.title, '', song.artist, song.score ? song.score.notes : 0]));
    db.close();
}

function judgeValues(score) {
    const values = { fast_pgreat: score.epg, slow_pgreat: score.lpg, fast_great: score.egr, slow_great: score.lgr };
    return JUDGES.map((name) => values[name] || 0);
}

function buildScore(DatabaseSync, workFile, outDir) {
    const db = new DatabaseSync(workFile);
    db.exec(`
        CREATE TABLE score_best (chart_sha256 TEXT NOT NULL, ln_policy TEXT NOT NULL, double_option TEXT NOT NULL DEFAULT 'Off',
            rule_mode TEXT NOT NULL DEFAULT 'Beatoraja', clear_type TEXT NOT NULL, ${JUDGES.map((j) => `${j} INTEGER NOT NULL`).join(', ')},
            max_combo INTEGER NOT NULL, bp INTEGER NOT NULL, play_count INTEGER NOT NULL, clear_count INTEGER NOT NULL, played_at INTEGER NOT NULL,
            PRIMARY KEY (chart_sha256, ln_policy, double_option, rule_mode));
        CREATE TABLE score_history (id INTEGER PRIMARY KEY, chart_sha256 TEXT NOT NULL, ln_policy TEXT NOT NULL, double_option TEXT NOT NULL DEFAULT 'Off',
            played_at INTEGER NOT NULL, clear_type TEXT NOT NULL, total_notes INTEGER NOT NULL, ex_score INTEGER NOT NULL, bp INTEGER NOT NULL,
            max_combo INTEGER NOT NULL, ${JUDGES.map((j) => `${j} INTEGER NOT NULL DEFAULT 0`).join(', ')}, autoplay INTEGER NOT NULL DEFAULT 0,
            source_kind TEXT NOT NULL, old_clear_type TEXT, old_ex_score INTEGER, old_max_combo INTEGER, old_bp INTEGER);
        CREATE TABLE imported_best_updates (target_kind TEXT NOT NULL, target_hash TEXT NOT NULL, source_kind TEXT NOT NULL, source_mode INTEGER NOT NULL,
            ln_policy TEXT NOT NULL, rule_mode TEXT NOT NULL, played_at INTEGER NOT NULL, old_clear INTEGER NOT NULL, new_clear INTEGER NOT NULL,
            old_ex INTEGER NOT NULL, new_ex INTEGER NOT NULL, old_combo INTEGER NOT NULL, new_combo INTEGER NOT NULL, old_bp INTEGER, new_bp INTEGER,
            old_avg_us INTEGER, new_avg_us INTEGER);
        CREATE TABLE imported_daily_stats (day INTEGER PRIMARY KEY, plays INTEGER NOT NULL, clears INTEGER NOT NULL, seconds INTEGER NOT NULL,
            maxcombo INTEGER NOT NULL, epg INTEGER NOT NULL, lpg INTEGER NOT NULL, egr INTEGER NOT NULL, lgr INTEGER NOT NULL, egd INTEGER NOT NULL,
            lgd INTEGER NOT NULL, ebd INTEGER NOT NULL, lbd INTEGER NOT NULL, epr INTEGER NOT NULL, lpr INTEGER NOT NULL, ems INTEGER NOT NULL, lms INTEGER NOT NULL);
    `);

    // ベスト。Alpha One には LR2 判定の記録も置く（beatoraja 判定の記録が優先されること）
    const bestRows = [];
    for (const song of SONGS) {
        for (const [lnPolicy, score] of [['ForceLn', song.score], ['ForceCn', song.scoreCn]]) {
            if (!score) continue;
            bestRows.push([song.sha256, lnPolicy, 'Beatoraja', CLEAR_TYPE[score.clear], ...judgeValues(score), 0, score.minbp, 1, 1, jst('2026-06-01T00:00:00')]);
        }
    }
    bestRows.push([SONGS[0].sha256, 'ForceLn', 'LR2', 'Failed', ...judgeValues({ epg: 1, lpg: 0, egr: 0, lgr: 0 }), 0, 999, 1, 0, jst('2026-06-01T00:00:00')]);
    run(db, `INSERT INTO score_best (chart_sha256, ln_policy, rule_mode, clear_type, ${JUDGES.join(', ')}, max_combo, bp, play_count, clear_count, played_at)
             VALUES (?,?,?,?,${JUDGES.map(() => '?').join(',')},?,?,?,?,?)`, bestRows);

    const imported = SCORELOG.filter((log) => !log.at.startsWith(BMZ_DAY));
    const local = SCORELOG.filter((log) => log.at.startsWith(BMZ_DAY));
    run(db, `INSERT INTO imported_best_updates (target_kind, target_hash, source_kind, source_mode, ln_policy, rule_mode, played_at,
             old_clear, new_clear, old_ex, new_ex, old_combo, new_combo, old_bp, new_bp) VALUES ('chart',?, 'Beatoraja', 0, 'ForceLn', 'Beatoraja', ?,?,?,?,?,0,0,?,?)`,
        imported.map((log) => [log.sha256, jst(log.at), log.oldclear, log.clear, log.oldscore, log.score,
            log.oldminbp === BP_NOT_PLAYED ? null : log.oldminbp, log.minbp]));

    // 日別の累計（BMZ でのプレイの日と、プレイの無い日は除く。BMZ でのプレイの日は score_history から求まる）
    const dailyRows = PLAYER_TOTALS.filter(([date]) => date !== BMZ_DAY && date !== '2026-06-15').map(([date, total]) => {
        const epg = Math.floor(total / 2);
        const lpg = Math.floor(total / 4);
        return [jst(`${date}T00:00:00`), 1, 1, 0, 0, epg, lpg, total - epg - lpg, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    });
    run(db, `INSERT INTO imported_daily_stats VALUES (${dailyRows[0].map(() => '?').join(',')})`, dailyRows);

    // ここからは WAL にだけ書く（チェックポイントさせずに、開いたままファイルを複写する）
    db.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0;');
    const historySql = `INSERT INTO score_history (chart_sha256, ln_policy, played_at, clear_type, total_notes, ex_score, bp, max_combo,
        ${JUDGES.join(', ')}, autoplay, source_kind, old_clear_type, old_ex_score, old_max_combo, old_bp)
        VALUES (?, 'ForceLn', ?, ?, 0, ?, ?, ?, ${JUDGES.map(() => '?').join(',')}, ?, ?, ?, ?, ?, ?)`;
    const localRows = local.map((log) => {
        const judges = LOCAL_JUDGES[log.sha256] || LOCAL_JUDGES.default;
        // 変化の無い記録（Beta Hard）も、beatoraja と同じくコンボの更新で記録に残る
        return [log.sha256, jst(log.at), CLEAR_TYPE[log.clear], log.score, log.minbp, 101, ...JUDGES.map((j) => judges[j] || 0), 0, 'Local',
            CLEAR_TYPE[log.oldclear], log.oldscore, 100, log.oldminbp === BP_NOT_PLAYED ? null : log.oldminbp];
    });
    // 集計に入らない記録: オートプレイと、beatoraja から取り込んだ集計行
    const ignored = [
        [SONGS[3].sha256, jst(`${BMZ_DAY}T21:00:00`), 'Max', 4000, 0, 2000, ...JUDGES.map(() => 500), 1, 'Local', 'Normal', 2100, 101, 10],
        [SONGS[3].sha256, jst(`${BMZ_DAY}T21:30:00`), 'Max', 4000, 0, 2000, ...JUDGES.map(() => 500), 0, 'Beatoraja', 'Normal', 2100, 101, 10],
    ];
    run(db, historySql, [...localRows, ...ignored]);

    const profileDir = path.join(outDir, 'profiles', 'default');
    fs.mkdirSync(profileDir, { recursive: true });
    fs.copyFileSync(workFile, path.join(profileDir, 'score.db'));
    fs.copyFileSync(`${workFile}-wal`, path.join(profileDir, 'score.db-wal'));
    db.close();
}

function buildBmzFixtures() {
    const { DatabaseSync } = require('node:sqlite');
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
    const dataDir = path.join(OUT_DIR, 'data');
    const workDir = path.join(OUT_DIR, 'work');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(workDir, { recursive: true });
    buildLibrary(DatabaseSync, path.join(dataDir, 'library.db'));
    buildScore(DatabaseSync, path.join(workDir, 'score.db'), dataDir);
    fs.rmSync(workDir, { recursive: true, force: true });
}

module.exports = buildBmzFixtures;

if (require.main === module) {
    buildBmzFixtures();
    console.log(`BMZ fixtures written to ${OUT_DIR}`);
}
