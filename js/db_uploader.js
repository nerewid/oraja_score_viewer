import { t } from './i18n.js';
import { logger } from './utils/logger.js';
import { convertBmz, BmzFormatError } from './bmz/bmz_converter.js';

let scoreDbData;
let scorelogDbData;
let songdataDbData;
let sqlPromise;

document.addEventListener('DOMContentLoaded', () => {
    // index.html が <base> でリポジトリのトップを指しているため、wasm の場所は baseURI 基準で解決する
    sqlPromise = initSqlJs({
        locateFile: filename => new URL(`js/lib/${filename}`, document.baseURI).href
    });
});

// 手動アップロード: 「〜を読み込む」ボタンは非表示の file input を開くだけ
for (const name of ['score', 'scorelog', 'songdata']) {
    const fileInput = document.getElementById(`fileInput${name}`);
    document.getElementById(`upload${name}db`).addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', handleFileSelect(`${name}.db`), false);
}

// 手動アップロード（BMZ Player）: library.db と score.db を、それぞれ -wal と一緒に選べる
const bmzFiles = { library: null, score: null };
for (const name of ['library', 'score']) {
    const fileInput = document.getElementById(`fileInputBmz${name}`);
    if (!fileInput) continue;
    document.getElementById(`uploadBmz${name}`).addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', handleBmzFileSelect(name), false);
}

// 各DBについて、アプリが参照するテーブル。読み込み時に存在を検証する
const REQUIRED_TABLES = {
    "score.db": ["score", "player"],
    "scorelog.db": ["scorelog"],
    "songdata.db": ["song"],
};

/**
 * SQLite として読めること・必要なテーブルがあることを検証する。
 * sql.js は Database 生成時にはファイルの中身を検証しないため、ここで実際にクエリを実行して確かめる。
 * @throws 問題があれば、画面にそのまま表示できる翻訳済みメッセージの Error
 */
function validateDb(db, expectedFileName) {
    let tableNames;
    try {
        const result = db.exec("SELECT name FROM sqlite_master WHERE type = 'table'");
        tableNames = result.length > 0 ? result[0].values.map(([name]) => String(name).toLowerCase()) : [];
    } catch (e) {
        throw new Error(t('message.not_sqlite'));
    }

    const missingTables = REQUIRED_TABLES[expectedFileName].filter(name => !tableNames.includes(name));
    if (missingTables.length > 0) {
        throw new Error(t('message.missing_table', { table: missingTables.join(', '), file: expectedFileName }));
    }
}

/**
 * ArrayBuffer から DB を読み込み、検証・module 変数への格納までを行う共通処理。
 * 手動アップロード（input）とフォルダ選択（File System Access API）の両経路から呼ばれる。
 * 成功/失敗は対応する message-* 要素にも反映し、失敗時は例外を再スローして呼び出し元に通知する。
 *
 * @param {string} expectedFileName "score.db" | "scorelog.db" | "songdata.db"
 * @param {ArrayBuffer} arrayBuffer 読み込んだファイルの中身
 */
async function loadDbFromArrayBuffer(expectedFileName, arrayBuffer, { showMessage = true } = {}) {
    const messageArea = showMessage ? document.getElementById("message-" + expectedFileName.replace(".db", "")) : null;
    try {
        const uint8Array = new Uint8Array(arrayBuffer);
        const SQL = await sqlPromise;
        const db = new SQL.Database(uint8Array);
        try {
            validateDb(db, expectedFileName);
            logger.debug(expectedFileName + "の読み込みに成功しました");
        } finally {
            // 検証用に開いただけなので必ず閉じる。以降の処理は保持したバイト列からDBを開き直すため、
            // ここでインデックスを作っても残らない（インデックスはクエリを実行する側で作成する）
            db.close();
        }

        if (expectedFileName === "score.db") {
            scoreDbData = uint8Array;
        } else if (expectedFileName === "scorelog.db") {
            scorelogDbData = uint8Array;
        } else if (expectedFileName === "songdata.db") {
            songdataDbData = uint8Array;
        }

        if (scoreDbData && scorelogDbData && songdataDbData) {
            document.getElementById("processData").disabled = false;
        }

        if (messageArea) {
            messageArea.textContent = t('message.load_success');
            messageArea.classList.remove("message-error");
            messageArea.classList.add("message-success");
        }
    } catch (e) {
        if (messageArea) {
            messageArea.textContent = t('message.load_failed') + e.message;
            messageArea.classList.remove("message-success");
            messageArea.classList.add("message-error");
        }
        throw e;
    }
}

function handleFileSelect(expectedFileName) {
  return async function(event){
      const files = event.target.files;
      if (files.length == 0) return;
      const file = files[0];

      try {
          const arrayBuffer = await file.arrayBuffer();
          await loadDbFromArrayBuffer(expectedFileName, arrayBuffer);
      } catch (e) {
          console.error(expectedFileName + "の読み込みに失敗しました:" + e);
      }
  };
}

/**
 * BMZ Player の DB を beatoraja 形式に変換し、beatoraja の 3 つの DB と同じ経路で読み込む。
 * フォルダ選択と手動アップロードの両方から呼ばれる。手動アップロード欄（beatoraja 用）の表示は変えない。
 * @param {{library: ArrayBuffer, libraryWal?: ArrayBuffer, score: ArrayBuffer, scoreWal?: ArrayBuffer}} buffers
 * @throws 画面にそのまま表示できる翻訳済みメッセージの Error
 */
async function loadBmzFromArrayBuffers(buffers) {
    const toBytes = (buffer) => (buffer ? new Uint8Array(buffer) : undefined);
    const SQL = await sqlPromise;
    let converted;
    try {
        converted = convertBmz(SQL, {
            library: toBytes(buffers.library), libraryWal: toBytes(buffers.libraryWal),
            score: toBytes(buffers.score), scoreWal: toBytes(buffers.scoreWal),
        });
    } catch (e) {
        if (e instanceof BmzFormatError) {
            throw new Error(e.code === 'missing_table'
                ? t('bmz.error_missing_table', { detail: e.detail })
                : t('bmz.error_not_sqlite', { file: e.detail }));
        }
        throw e;
    }
    logger.debug(`BMZ の DB を変換しました: 譜面 ${converted.stats.charts} 件, BMZ でのプレイ ${converted.stats.localPlays} 件`);
    await loadDbFromArrayBuffer('score.db', converted.score.buffer, { showMessage: false });
    await loadDbFromArrayBuffer('scorelog.db', converted.scorelog.buffer, { showMessage: false });
    await loadDbFromArrayBuffer('songdata.db', converted.songdata.buffer, { showMessage: false });
    return converted.stats;
}

// 選んだファイル群から、DB 本体（*.db）と WAL（*.db-wal）を振り分ける
async function splitDbAndWal(files) {
    let db = null;
    let wal = null;
    for (const file of files) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('-wal')) wal = file;
        else if (lower.endsWith('.db')) db = file;
    }
    return {
        db: db ? await db.arrayBuffer() : null,
        wal: wal ? await wal.arrayBuffer() : null,
        dbName: db ? db.name : null,
        walName: wal ? wal.name : null,
    };
}

function showBmzMessage(element, text, kind) {
    if (!element) return;
    element.textContent = text;
    element.classList.remove('message-error', 'message-success');
    if (kind) element.classList.add(`message-${kind}`);
}

function handleBmzFileSelect(name) {
    return async function (event) {
        const files = Array.from(event.target.files || []);
        if (files.length === 0) return;
        const message = document.getElementById(`message-bmz-${name}`);
        const status = document.getElementById('message-bmz');
        const picked = await splitDbAndWal(files);
        if (!picked.db) {
            bmzFiles[name] = null;
            showBmzMessage(message, t('bmz.error_no_db'), 'error');
            return;
        }
        bmzFiles[name] = picked;
        showBmzMessage(message, picked.walName ? t('bmz.selected_with_wal', { file: picked.dbName, wal: picked.walName })
            : t('bmz.selected', { file: picked.dbName }), 'success');
        if (!bmzFiles.library || !bmzFiles.score) return;

        showBmzMessage(status, t('folder.loading'));
        try {
            await loadBmzFromArrayBuffers({
                library: bmzFiles.library.db, libraryWal: bmzFiles.library.wal,
                score: bmzFiles.score.db, scoreWal: bmzFiles.score.wal,
            });
            showBmzMessage(status, t('bmz.load_success'), 'success');
        } catch (e) {
            console.error('BMZ の DB の読み込みに失敗しました:' + e);
            showBmzMessage(status, t('message.load_failed') + e.message, 'error');
        }
    };
}

/**
 * DB処理完了後にUint8Arrayデータのメモリを解放する関数
 * scoreDbDataはlamp_graph_generatorで引き続き使用されるため解放しない
 */
function releaseScorelogData() {
    scorelogDbData = null;
}

export { scoreDbData, scorelogDbData, songdataDbData, sqlPromise, releaseScorelogData, loadDbFromArrayBuffer, loadBmzFromArrayBuffers };