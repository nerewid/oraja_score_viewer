// --- 読み込んだ DB の処理: ヒートマップを描画し、scorelog から日別の更新履歴を作って Score Log Viewer に表示する ---
import { scoreDbData, scorelogDbData, songdataDbData, sqlPromise } from './db_uploader.js';
import { renderHeatmaps } from './heatmap_generator.js';
import { createJsonFromScoreLogs } from './json_creator.js';
import { findScoresBySha256s, findMissingSha256sByMd5s } from './score_data_processor.js';
import { generateScoreLogView } from './html_generator.js';
import { initializePagination } from './pagination.js';
import { initializeSongHistory } from './song_history.js';
import { t } from './i18n.js';
import { BP_NOT_PLAYED, INITIAL_CLEAR } from './constants.js';
import { logger } from './utils/logger.js';
import { formatDate } from './utils/date_format.js';
import { fetchJson } from './utils/table_loader.js';
import { showScreen, showLoading, updateLoading, showProcessError } from './process_ui.js';

// SHA256 → MD5 の対応表。Lamp Viewer が逆引きMapを作るために参照する
let sha256ToMd5Map = null;

// 手動で選んだファイルの処理を始める。フォルダから読み込んだ場合は folder_picker.js が続けて呼ぶ
document.getElementById("processData").addEventListener("click", () => processLoadedData());
// 日付の切り替え時刻を変えたら、読み込み済みの DB で集計し直す
document.addEventListener('day-boundary-changed', () => processLoadedData());
// 前のデータと混ざらないよう、ページごと読み込み直して最初の画面に戻る
document.getElementById("reselect-data").addEventListener("click", () => window.location.reload());

/**
 * 読み込み済みの3つの DB を集計し、結果画面を表示する。設定を変えて集計し直すときも同じ処理を使う。
 * 完了したら document に data-processed イベントを発火する（失敗した場合は読み込み画面に戻してエラーを表示する）
 */
export async function processLoadedData() {
    if (!scoreDbData || !scorelogDbData || !songdataDbData) {
        alert(t('alert.missing_db'));
        return;
    }
    await showLoading(t('loading.db_init'), 10);

    try {
        // ここで失敗した場合（score.db が壊れている等）は以降の処理に進まず、エラーを表示する
        await renderHeatmaps();

        const jsonOutput = await createScoreHistory();

        await updateLoading(t('loading.html_gen'), 85);
        const { html, days } = await generateScoreLogView(jsonOutput);

        await updateLoading(t('loading.display'), 95);
        document.getElementById("results-area").innerHTML = html;
        // 結果とローディングが同時に見えないよう、結果の準備ができてから入れ替える
        showScreen('results');
        scrollHeatmapsToLatest();

        const pagination = initializePagination();
        initializeSongHistory(days, pagination);

        // ダウンロードボタンはテンプレートが生成するため、存在する場合のみ登録する
        const downloadBtn = document.getElementById("downloadJson");
        if (downloadBtn) {
            downloadBtn.addEventListener("click", () => downloadJson(jsonOutput));
        }
        document.dispatchEvent(new CustomEvent('data-processed'));
    } catch (error) {
        console.error("データ処理エラー:", error);
        showProcessError(error);
    }
}

// ヒートマップが横スクロールになる狭い画面では、最新の月が見える位置から始める。
// 表示されていないと効かないため、Lamp Viewer を開いたまま集計し直したときは、タブを切り替えた時点で行う
function scrollHeatmapsToLatest() {
    const scroll = () => document.querySelectorAll('.heatmap-scroll').forEach((el) => { el.scrollLeft = el.scrollWidth; });
    if (document.getElementById('tabA').classList.contains('active')) {
        scroll();
    } else {
        document.getElementById('tab-btn-a').addEventListener('click', scroll, { once: true });
    }
}

/**
 * scorelog と難易度表を突き合わせ、日付 → 曲名 → 更新内容 の更新履歴を作成する
 * @returns {Promise<object>}
 * @throws 難易度表の読み込みに失敗した場合など
 */
async function createScoreHistory() {
    logger.time("prepation");
    const SQL = await sqlPromise;
    await updateLoading(t('loading.db_loading'), 20);
    const scorelogDb = new SQL.Database(scorelogDbData);
    const songdataDb = new SQL.Database(songdataDbData);

    try {
        // ハッシュのIN句検索を速くするインデックスを、クエリを実行するこのDBインスタンスに作る。
        // （保持しているバイト列には残らないため、読み込み時ではなくここで作成する）
        createIndex(songdataDb, "CREATE INDEX IF NOT EXISTS idx_song_md5 ON song (md5)");
        createIndex(scorelogDb, "CREATE INDEX IF NOT EXISTS idx_scorelog_sha256_date ON scorelog (sha256, date)");

        await updateLoading(t('loading.table_loading'), 30);
        const mergedDifficultyTables = await loadJsonFile('difficulty_table_data/merged_difficulty_tables.json');
        if (!mergedDifficultyTables) {
            throw new Error(t('error.tables_load_failed'));
        }
        if (!Array.isArray(mergedDifficultyTables.songs)) {
            throw new Error(t('error.tables_invalid'));
        }
        logger.timeEnd("prepation");

        await updateLoading(t('loading.song_prep'), 40);
        const songDataMap = createSongDataMap(mergedDifficultyTables.songs);

        await updateLoading(t('loading.hash_mapping'), 50);
        sha256ToMd5Map = await createSha256ToMd5Map(songdataDb, mergedDifficultyTables.songs);

        logger.time("find scores");
        await updateLoading(t('loading.score_search'), 60);
        const scorelogEntries = await findScoresBySha256s(scorelogDb, sha256ToMd5Map, songDataMap);
        logger.timeEnd("find scores");

        logger.time("create json");
        await updateLoading(t('loading.json_create'), 70);
        const jsonOutput = createJsonFromScoreLogs(scorelogEntries);
        logger.timeEnd("create json");

        return jsonOutput;
    } finally {
        // エラー時も、開いたDBは必ず閉じる（再実行のたびにメモリが増えないようにする）
        scorelogDb.close();
        songdataDb.close();
    }
}

/**
 * インデックスを作成する。失敗しても検索が遅くなるだけなので、警告を出して処理は続ける。
 * @param {object} db - sql.js のDBインスタンス
 * @param {string} statement - CREATE INDEX 文
 */
function createIndex(db, statement) {
    try {
        db.run(statement);
    } catch (error) {
        console.warn("インデックスの作成に失敗しました（処理は継続します）:", error);
    }
}

/**
 * JSONファイルをロードする。取得・パースに失敗した場合はnullを返す。
 * @param {string} file - ロードするJSONファイルのパス
 * @returns {Promise<object|null>}
 */
async function loadJsonFile(file) {
    try {
        return await fetchJson(file, (status) => `HTTP error! status: ${status} for ${file}`);
    } catch (error) {
        console.error(`JSON読み込みエラー(${file}):`, error);
        return null;
    }
}

/**
 * 楽曲データの配列から、MD5をキーとするMapを作成する（md5を持たない楽曲は除外）
 * @param {Array<object>} songs
 * @returns {Map<string, object>}
 */
function createSongDataMap(songs) {
    logger.time("create songdatamap");
    const songDataMap = new Map();
    for (const song of songs) {
        if (song.md5) {
            songDataMap.set(song.md5, song);
        }
    }
    logger.timeEnd("create songdatamap");
    return songDataMap;
}

/**
 * SHA256をキー、MD5を値とするMapを作成する。
 * 難易度表にSHA256が無い楽曲は、MD5を使ってsongdata.dbからSHA256を検索して補う。
 * @param {object} db - songdata.db の sql.js インスタンス
 * @param {Array<object>} songs
 * @returns {Promise<Map<string, string>>}
 */
async function createSha256ToMd5Map(db, songs) {
    logger.time("append songdatamap");
    const result = new Map();
    const missingMd5List = [];

    for (const song of songs) {
        if (song.sha256) {
            result.set(song.sha256, song.md5);
        } else if (song.md5) {
            missingMd5List.push(song.md5);
        }
    }

    const missingSha256Map = await findMissingSha256sByMd5s(db, missingMd5List);
    for (const [md5, sha256] of missingSha256Map) {
        result.set(sha256, md5);
    }
    logger.timeEnd("append songdatamap");
    return result;
}

/**
 * 更新履歴をJSONファイルとしてダウンロードさせる
 * @param {object} jsonData - 日付 → 曲名 → 更新内容 のオブジェクト
 */
function downloadJson(jsonData) {
    const jsonString = JSON.stringify(toDownloadData(jsonData), null, 2);
    const url = URL.createObjectURL(new Blob([jsonString], { type: "application/json" }));

    const link = document.createElement("a");
    link.href = url;
    link.download = `score_data_${formatDate(new Date(), '-')}.json`;
    link.click();

    URL.revokeObjectURL(url);
}

/**
 * ダウンロード用に、内部値を読みやすい表記へ置き換えて日付の昇順に並べる
 * （sha256は除外、未プレイのBPは"Not Played"、ランプ変化なしは"Unchanged"）
 */
function toDownloadData(data) {
    const entries = Object.entries(data).map(([date, songData]) => {
        const processedSongData = {};
        for (const songTitle in songData) {
            const { sha256, ...entry } = songData[songTitle];
            if (entry.old_bp === BP_NOT_PLAYED) {
                entry.old_bp = "Not Played";
            }
            if (entry.clear === INITIAL_CLEAR) {
                entry.clear = "Unchanged";
            }
            processedSongData[songTitle] = entry;
        }
        return [date, processedSongData];
    });

    entries.sort(([dateA], [dateB]) => new Date(dateA) - new Date(dateB));
    return Object.fromEntries(entries);
}

function getSha256ToMd5Map() {
    return sha256ToMd5Map;
}

export { getSha256ToMd5Map };
