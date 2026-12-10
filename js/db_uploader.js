import { t } from './i18n.js';
import { logger } from './utils/logger.js';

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
 * ArrayBuffer から DB を読み込み、検証・インデックス作成・module 変数への格納までを行う共通処理。
 * 手動アップロード（input）とフォルダ選択（File System Access API）の両経路から呼ばれる。
 * 成功/失敗は対応する message-* 要素にも反映し、失敗時は例外を再スローして呼び出し元に通知する。
 *
 * @param {string} expectedFileName "score.db" | "scorelog.db" | "songdata.db"
 * @param {ArrayBuffer} arrayBuffer 読み込んだファイルの中身
 */
async function loadDbFromArrayBuffer(expectedFileName, arrayBuffer) {
    const messageArea = document.getElementById("message-" + expectedFileName.replace(".db", ""));
    try {
        const uint8Array = new Uint8Array(arrayBuffer);
        const SQL = await sqlPromise;
        const db = new SQL.Database(uint8Array);
        try {
            validateDb(db, expectedFileName);
            logger.debug(expectedFileName + "の読み込みに成功しました");

            // インデックス作成処理
            if (expectedFileName === "songdata.db") {
                db.run("CREATE INDEX IF NOT EXISTS idx_song_md5 ON song (md5);");
                logger.debug("songdata.dbのmd5インデックスを作成しました");
            } else if (expectedFileName === "scorelog.db") {
                db.run("CREATE INDEX IF NOT EXISTS idx_scorelog_sha256_date ON scorelog (sha256, date);"); // 複合インデックスを作成
                logger.debug("scorelog.dbの(sha256, date)複合インデックスを作成しました");
                db.run("CREATE INDEX IF NOT EXISTS idx_scorelog_sha256 ON scorelog (sha256);"); // sha256単独のインデックスも作成(findMatchingScoresで使用)
                logger.debug("scorelog.dbのsha256インデックスを作成しました");
            }
        } finally {
            // 検証やインデックス作成に失敗しても、開いたDBは必ず閉じる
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
 * DB処理完了後にUint8Arrayデータのメモリを解放する関数
 * scoreDbDataはlamp_graph_generatorで引き続き使用されるため解放しない
 */
function releaseScorelogData() {
    scorelogDbData = null;
}

export { scoreDbData, scorelogDbData, songdataDbData, sqlPromise, releaseScorelogData, loadDbFromArrayBuffer };