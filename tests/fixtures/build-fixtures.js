// 合成データから beatoraja 形式の DB と難易度表 JSON を tests/.generated/ に生成する。
// テスト開始前に tests/global-setup.js から呼ばれる（単体でも `node tests/fixtures/build-fixtures.js` で実行可能）。
// SQLite ファイルの生成には、アプリが同梱している sql.js（js/lib/sql-wasm.js）をそのまま使う。

const fs = require('fs');
const path = require('path');
const { SONGS, TABLES, SCORELOG, PLAYER_TOTALS, SECOND_PLAYER, jst } = require('./dataset.js');

const LIB_DIR = path.join(__dirname, '..', '..', 'js', 'lib');
const OUT_DIR = path.join(__dirname, '..', '.generated');

// beatoraja 0.8 系のテーブル定義（アプリが参照する列を含む実際のスキーマ）
const SCHEMA = {
    score: 'CREATE TABLE [score] ([sha256] TEXT NOT NULL,[mode] INTEGER,[clear] INTEGER,[epg] INTEGER,[lpg] INTEGER,[egr] INTEGER,[lgr] INTEGER,[egd] INTEGER,[lgd] INTEGER,[ebd] INTEGER,[lbd] INTEGER,[epr] INTEGER,[lpr] INTEGER,[ems] INTEGER,[lms] INTEGER,[notes] INTEGER,[combo] INTEGER,[minbp] INTEGER,[playcount] INTEGER,[clearcount] INTEGER,[history] INTEGER,[scorehash] TEXT,[option] INTEGER,[random] INTEGER,[date] INTEGER,[state] INTEGER,PRIMARY KEY(sha256, mode))',
    player: 'CREATE TABLE [player] ([date] INTEGER,[playcount] INTEGER,[clear] INTEGER,[epg] INTEGER,[lpg] INTEGER,[egr] INTEGER,[lgr] INTEGER,[egd] INTEGER,[lgd] INTEGER,[ebd] INTEGER,[lbd] INTEGER,[epr] INTEGER,[lpr] INTEGER,[ems] INTEGER,[lms] INTEGER,[playtime] INTEGER,[combo] INTEGER,[maxcombo] INTEGER,[scorehash] TEXT,PRIMARY KEY(date))',
    scorelog: 'CREATE TABLE [scorelog] ([sha256] TEXT NOT NULL,[mode] INTEGER,[clear] INTEGER,[oldclear] INTEGER,[score] INTEGER,[oldscore] INTEGER,[combo] INTEGER,[oldcombo] INTEGER,[minbp] INTEGER,[oldminbp] INTEGER,[date] INTEGER)',
    song: 'CREATE TABLE [song] ([md5] TEXT NOT NULL,[sha256] TEXT NOT NULL,[title] TEXT,[artist] TEXT,[path] TEXT,[notes] INTEGER,PRIMARY KEY(path))',
};

function insertAll(db, sql, rows) {
    const stmt = db.prepare(sql);
    rows.forEach((row) => stmt.run(row));
    stmt.free();
}

function buildScoreDb(SQL, songs = SONGS) {
    const db = new SQL.Database();
    db.run(SCHEMA.score);
    db.run(SCHEMA.player);

    const scoreRows = [];
    for (const song of songs) {
        for (const [mode, score] of [[0, song.score], [1, song.scoreCn]]) {
            if (!score) continue;
            scoreRows.push([song.sha256, mode, score.clear, score.epg, score.lpg, score.egr, score.lgr, score.notes, score.minbp]);
        }
    }
    insertAll(db, 'INSERT INTO score (sha256, mode, clear, epg, lpg, egr, lgr, notes, minbp) VALUES (?,?,?,?,?,?,?,?,?)', scoreRows);

    // 累計は複数の判定列に分散させる（アプリは epg + lpg + egr + lgr + egd + lgd を合算する）
    const playerRows = PLAYER_TOTALS.map(([date, total]) => {
        const epg = Math.floor(total / 2);
        const lpg = Math.floor(total / 4);
        return [jst(`${date}T00:00:00`), epg, lpg, total - epg - lpg, 0, 0, 0];
    });
    insertAll(db, 'INSERT INTO player (date, epg, lpg, egr, lgr, egd, lgd) VALUES (?,?,?,?,?,?,?)', playerRows);
    return db;
}

function buildScorelogDb(SQL, logs = SCORELOG) {
    const db = new SQL.Database();
    db.run(SCHEMA.scorelog);
    insertAll(db, 'INSERT INTO scorelog (sha256, mode, clear, oldclear, score, oldscore, combo, oldcombo, minbp, oldminbp, date) VALUES (?,0,?,?,?,?,0,0,?,?,?)',
        logs.map((log) => [log.sha256, log.clear, log.oldclear, log.score, log.oldscore, log.minbp, log.oldminbp, jst(log.at)]));
    return db;
}

function buildSongdataDb(SQL) {
    const db = new SQL.Database();
    db.run(SCHEMA.song);
    insertAll(db, 'INSERT INTO song (md5, sha256, title, artist, path, notes) VALUES (?,?,?,?,?,?)',
        SONGS.filter((song) => song.inSongdata).map((song) => [song.md5, song.sha256, song.title, song.artist, `bms/${song.id}.bms`, song.score ? song.score.notes : 0]));
    return db;
}

// 検証は通る（score / player テーブルはある）が、player に必要な列が無く処理時にエラーになる score.db
function buildBrokenScoreDb(SQL) {
    const db = new SQL.Database();
    db.run(SCHEMA.score);
    db.run('CREATE TABLE [player] ([date] INTEGER, PRIMARY KEY(date))');
    return db;
}

// 個別の難易度表 JSON（raw_difficulty_table_data/<internalFileName>.json 相当）
function buildRawTable(table) {
    const songs = SONGS.filter((song) => song.levels[table.internalFileName] !== undefined).map((song) => {
        const entry = { md5: song.md5, title: song.title, artist: song.artist, level: song.levels[table.internalFileName] };
        if (song.shaInTable) entry.sha256 = song.sha256;
        for (const key of ['url', 'url_diff', 'site_url']) {
            if (song[key]) entry[key] = song[key];
        }
        return entry;
    });
    return { shortName: table.shortName, songs };
}

// 統合済みの難易度表 JSON（difficulty_table_data/merged_difficulty_tables.json 相当）
function buildMergedTables() {
    const songs = SONGS.map((song) => {
        const entry = { md5: song.md5, title: song.title, artist: song.artist };
        if (song.shaInTable) entry.sha256 = song.sha256;
        entry.levels = TABLES
            .filter((table) => song.levels[table.internalFileName] !== undefined)
            .map((table) => ({ level: song.levels[table.internalFileName], table: table.internalFileName, shortName: table.shortName }));
        return entry;
    });
    return { 'Last Update': '2026/06/15', tables: TABLES.map((table) => table.internalFileName), songs };
}

async function buildFixtures() {
    const initSqlJs = require(path.join(LIB_DIR, 'sql-wasm.js'));
    const SQL = await initSqlJs({ locateFile: (file) => path.join(LIB_DIR, file) });
    fs.mkdirSync(OUT_DIR, { recursive: true });

    const databases = {
        'score.db': buildScoreDb(SQL),
        'scorelog.db': buildScorelogDb(SQL),
        'songdata.db': buildSongdataDb(SQL),
        'score_broken.db': buildBrokenScoreDb(SQL),
        'score_second.db': buildScoreDb(SQL, SECOND_PLAYER.songs),
        'scorelog_second.db': buildScorelogDb(SQL, SECOND_PLAYER.scorelog),
    };
    for (const [name, db] of Object.entries(databases)) {
        fs.writeFileSync(path.join(OUT_DIR, name), Buffer.from(db.export()));
        db.close();
    }
    fs.writeFileSync(path.join(OUT_DIR, 'not_sqlite.db'), 'this is not a sqlite database. '.repeat(100));

    const writeJson = (name, data) => fs.writeFileSync(path.join(OUT_DIR, name), JSON.stringify(data, null, 2));
    writeJson('difficulty_tables.json', TABLES);
    writeJson('merged_difficulty_tables.json', buildMergedTables());
    TABLES.forEach((table) => writeJson(`${table.internalFileName}.json`, buildRawTable(table)));

    // 同じ内容の BMZ Player 形式の DB（tests/.generated/bmz/）
    require('./build-bmz-fixtures.js')();
}

module.exports = buildFixtures;

if (require.main === module) {
    buildFixtures().then(() => console.log(`fixtures written to ${OUT_DIR}`));
}
