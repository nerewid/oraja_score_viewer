// --- データ取得・処理モジュール ---

import { sqlPromise, scoreDbData, songdataDbData } from '../db_uploader.js';
import { getSha256ToMd5Map } from '../score_change_to_json.js';
import { executeBatchQuery } from '../utils/batch-query.js';
import { logger } from '../utils/logger.js';
import { fetchJson, extractTablesArray } from '../utils/table_loader.js';

// sql.js のコアオブジェクト (初期化後に設定)
let SQL = null;

// Md5 -> Sha256 の逆引きMap (初期化後に設定)
let Md5Tosha256Map;

// 難易度表の定義一覧（levels配列を含む）
let difficultyTablesConfig = [];

/**
 * sha256ToMd5Map から逆引き用の Md5Tosha256Map を作成する
 * @returns {Map<string, string>} MD5をキー、SHA256を値とするMap
 */
function createMd5ToSha256Map() {
    const sha256ToMd5Map = getSha256ToMd5Map();
    const md5Map = new Map();
    if (sha256ToMd5Map instanceof Map) {
        for (const [sha256, md5] of sha256ToMd5Map.entries()) {
            if (md5) { // md5が存在する場合のみ登録
                md5Map.set(md5, sha256);
            }
        }
    } else {
        console.error("インポートされた sha256ToMd5Map が Map オブジェクトではありません。");
    }
    return md5Map;
}

/**
 * 難易度表一覧のデータを読み込む
 * @returns {Promise<Array<object>>} 難易度表データの配列
 */
async function loadDifficultyTables() {
    const url = './raw_difficulty_table_data/difficulty_tables.json';
    try {
        const data = await fetchJson(url, (status) => `HTTP error! status: ${status} for ${url}`);
        let tables = extractTablesArray(data);
        if (tables === null) {
            console.warn(`予期しない形式の難易度表一覧データです (${url})`);
            tables = [];
        }

        // モジュール変数に保存（levels配列を保持）
        difficultyTablesConfig = tables;

        return tables;
    } catch (error) {
        console.error(`難易度表一覧データ(${url})の読み込みに失敗しました:`, error);
        throw error;
    }
}


/**
 * internalFileNameに基づいて難易度表データを読み込む
 * @param {string} internalFileName - 読み込むJSONファイル名 (拡張子なし)
 * @returns {Promise<object>} 楽曲データオブジェクト ({ songs: [...] })
 */
async function loadSongData(internalFileName) {
    const url = `./raw_difficulty_table_data/${internalFileName}.json`;
    try {
        return await fetchJson(url, (status) => `HTTP error! status: ${status} for ${url}`);
    } catch (error) {
        console.error(`楽曲データ(${url})の読み込みに失敗しました:`, error);
        throw error;
    }
}


/**
 * 指定された複数のSHA256ハッシュに対応するスコアデータをscoreDbData(Uint8Array)から一括取得する
 * @param {Array<string>} sha256List - 取得したいスコアのSHA256ハッシュ値の配列
 * @param {number} selectedLnModeValue - LNモード値
 * @returns {Promise<Map<string, { clear: number, minbp: number | null, notes: number, exscore: number }>>} - SHA256をキーとしたスコアデータのMap
 */
async function getScoresBySha256s(sha256List, selectedLnModeValue) {
    const modeNum = parseInt(selectedLnModeValue, 10);
    const queryTemplate = `SELECT sha256, clear, minbp, notes, epg, lpg, egr, lgr FROM score WHERE mode = ${modeNum} AND sha256 IN ({placeholders})`;

    const scoresMap = await executeBatchQuery(SQL, scoreDbData, queryTemplate, sha256List, (row, result) => {
        const clear = Number(row.clear);
        const minbp = row.minbp !== undefined && row.minbp !== null ? Number(row.minbp) : null;

        result.set(row.sha256, {
            clear: isNaN(clear) ? 0 : clear,
            minbp: isNaN(minbp) ? null : minbp,
            notes: Number(row.notes),
            exscore: (Number(row.epg) + Number(row.lpg)) * 2 + Number(row.egr) + Number(row.lgr)
        });
    });

    logger.debug(`スコア一括取得完了。取得できたスコア数: ${scoresMap.size}`);
    return scoresMap;
}


/**
 * 指定された複数のSHA256ハッシュに対応する楽曲データがsongdataに存在するか判定する
 * @param {Array<string>} sha256List - 確認したいSHA256ハッシュ値の配列
 * @returns {Promise<Set<string>>} - 存在するSHA256のSet
 */
async function checkExistSongsBySha256s(sha256List) {
    const queryTemplate = `SELECT sha256 FROM song WHERE sha256 IN ({placeholders})`;

    const existingSongs = await executeBatchQuery(SQL, songdataDbData, queryTemplate, sha256List, (row, result) => {
        result.add(row.sha256);
    }, () => new Set());

    logger.debug(`楽曲データ一括取得完了。取得できた譜面数: ${existingSongs.size}`);
    return existingSongs;
}


/**
 * 楽曲リストとスコアデータを処理し、レベル別・クリア状況別に集計する
 * @param {Array<object>} songs - 楽曲データの配列
 * @param {number} selectedLnModeValue - LNモード値
 * @returns {Promise<{ aggregatedData: Map<string, Map<string, { count: number, songs: Array<object> }>> }>}
 */
async function processSongScores(songs, selectedLnModeValue) {
    const aggregatedData = new Map();

    if (!Md5Tosha256Map) {
        console.error("Md5Tosha256Mapが初期化されていません。");
        return { aggregatedData };
    }

    // --- フェーズ1: SHA256の特定（難易度表に無ければMD5から逆引き） ---
    const songInfos = songs.map(song => {
        let sha256 = song.sha256;
        if (!sha256 && song.md5 && Md5Tosha256Map.has(song.md5)) {
            sha256 = Md5Tosha256Map.get(song.md5);
        }
        return {
            level: String(song.level),
            title: song.title,
            site_url: song.site_url ? song.site_url : null,
            url: song.url || null,
            url_diff: song.url_diff || null,
            md5: song.md5,
            sha256: sha256
        };
    });
    const sha256List = Array.from(new Set(songInfos.map(info => info.sha256).filter(Boolean)));
    logger.debug(`フェーズ1完了。スコア取得対象のユニークなSHA256数: ${sha256List.length}`);

    // --- フェーズ2: スコアデータの一括取得 ---
    const existingSongs = await checkExistSongsBySha256s(sha256List);
    const scoresMap = await getScoresBySha256s(sha256List, 0);
    // LN以外のモードでは、そのモードのスコアがある譜面だけ上書きする
    const scoresMapXn = Number(selectedLnModeValue) !== 0
        ? await getScoresBySha256s(sha256List, selectedLnModeValue)
        : null;
    logger.debug("フェーズ2完了。");

    // --- フェーズ3: スコアデータのマージと集計 ---
    for (const songInfo of songInfos) {
        // songdata.db に譜面が無ければ No Chart(-1)、あってスコアが無ければ NoPlay(0)
        const hasChart = Boolean(songInfo.sha256) && existingSongs.has(songInfo.sha256);
        const score = hasChart
            ? (scoresMapXn?.get(songInfo.sha256) ?? scoresMap.get(songInfo.sha256))
            : undefined;

        const finalSongInfo = {
            ...songInfo,
            clear: String(score ? score.clear : (hasChart ? 0 : -1)),
            minbp: score ? score.minbp : null,
            notes: score ? score.notes : null,
            exscore: score ? score.exscore : null
        };

        if (!aggregatedData.has(finalSongInfo.level)) {
            aggregatedData.set(finalSongInfo.level, new Map());
        }
        const levelData = aggregatedData.get(finalSongInfo.level);

        if (!levelData.has(finalSongInfo.clear)) {
            levelData.set(finalSongInfo.clear, { count: 0, songs: [] });
        }
        const clearData = levelData.get(finalSongInfo.clear);
        clearData.count++;
        clearData.songs.push(finalSongInfo);
    }
    logger.debug("フェーズ3完了。");

    return { aggregatedData };
}

/**
 * SQL.jsを初期化する
 * @returns {Promise<void>}
 */
async function initializeSQL() {
    if (typeof sqlPromise === 'undefined') {
        throw new Error("sqlPromiseが定義されていません。");
    }
    SQL = await sqlPromise;
    logger.debug("SQL.jsの初期化完了");
}

/**
 * Md5Tosha256Mapを初期化する
 */
function initializeMd5Map() {
    Md5Tosha256Map = createMd5ToSha256Map();
    if (!Md5Tosha256Map || Md5Tosha256Map.size === 0) {
        console.warn("Md5Tosha256Mapの作成に失敗したか、空です。sha256ToMd5Mapを確認してください。");
    } else {
        logger.debug("Md5 to Sha256 Map 作成完了");
    }
}

/**
 * difficultyTablesConfigを取得する
 * @returns {Array<object>}
 */
function getDifficultyTablesConfig() {
    return difficultyTablesConfig;
}

/**
 * SQL初期化済みか確認する
 * @returns {boolean}
 */
function isSQLInitialized() {
    return SQL !== null;
}

export {
    initializeSQL,
    initializeMd5Map,
    loadDifficultyTables,
    loadSongData,
    processSongScores,
    getDifficultyTablesConfig,
    isSQLInitialized
};
