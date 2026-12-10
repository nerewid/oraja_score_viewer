// --- ヒートマップ用データの取得・集計（DOM には触れない） ---

import { sqlPromise } from './db_uploader.js';
import { UNIX_TO_MS, HEATMAP_CONFIG } from './constants.js';
import { getDayBoundaryHour } from './utils/day_boundary.js';

/**
 * SQLステートメントから全行をオブジェクト配列として取得する
 */
function collectRows(stmt) {
    const results = [];
    while (stmt.step()) {
        results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
}

/**
 * score.db / scorelog.db から日別の打鍵数と更新数を取得する
 * @param {Uint8Array} scoreDbData
 * @param {Uint8Array} scorelogDbData
 * @returns {Promise<{ notes: Array<{date: string, value: number}>, progress: Array<{date: string, value: number}> }>}
 */
export async function generateHeatmapData(scoreDbData, scorelogDbData) {
    try {
        // db_uploader.jsで初期化済みのPromiseを再利用（locateFile重複指定を排除）
        const SQL = await sqlPromise;
        const scoreDb = new SQL.Database(new Uint8Array(scoreDbData));
        const scorelogDb = new SQL.Database(new Uint8Array(scorelogDbData));

        try {
            return { notes: generateNotesData(scoreDb), progress: generateProgressData(scorelogDb) };
        } finally {
            // エラー発生時もメモリリークを防ぐため確実にクローズ
            scoreDb.close();
            scorelogDb.close();
        }
    } catch (error) {
        console.error("データベース処理エラー:", error);
        throw error;
    }
}

/**
 * player テーブルの累計判定数から、日別の打鍵数（前日との差分）を求める
 * @param {object} db - score.db の sql.js インスタンス
 * @returns {Array<{date: string, value: number}>} date は 'YYYY-MM-DD'
 */
export function generateNotesData(db) {
    try {
        const query = `
            SELECT date, epg + lpg + egr + lgr + egd + lgd AS total_score
            FROM player
            ORDER BY date ASC
        `;
        const results = collectRows(db.prepare(query));

        return results.map((row, index, array) => {
            let date = row.date;
            if (typeof date === 'number') {
                // player テーブルの date は日次スナップショット（常に0:00）のため、日付切り替え時刻のシフトは適用しない
                date = new Date(date * UNIX_TO_MS);
            }
            const formattedDate = date.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, "-");
            const value = index > 0 ? row.total_score - array[index - 1].total_score : 0;
            return { date: formattedDate, value };
        });
    } catch (error) {
        console.error("notesデータ生成エラー:", error);
        throw error;
    }
}

/**
 * scorelog から日別の更新数を求める（日付切り替え時刻を適用）
 * @param {object} db - scorelog.db の sql.js インスタンス
 * @returns {Array<{date: string, value: number}>} date は 'YYYY-MM-DD'
 */
function generateProgressData(db) {
    try {
        const offsetSeconds = getDayBoundaryHour() * 3600;
        const query = `
            SELECT strftime('%Y-%m-%d', date - ?, 'unixepoch') AS date, COUNT(*) AS value
            FROM scorelog
            GROUP BY strftime('%Y-%m-%d', date - ?, 'unixepoch')
            ORDER BY date
        `;
        const stmt = db.prepare(query);
        stmt.bind([offsetSeconds, offsetSeconds]);
        return collectRows(stmt);
    } catch (error) {
        console.error("progressデータ生成エラー:", error);
        throw error;
    }
}

// ヒートマップが表示している月を古い順に並べたキー配列（'YYYY-MM'）を作る
function buildMonthKeys() {
    const today = new Date();
    const keys = [];
    for (let back = HEATMAP_CONFIG.RANGE_MONTHS - 1; back >= 0; back--) {
        const month = new Date(today.getFullYear(), today.getMonth() - back, 1);
        keys.push(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`);
    }
    return keys;
}

/**
 * 日別データを、ヒートマップが表示している月ごとの合計とプレー日数に畳み込む
 * @param {Array<{date: string, value: number}>} dailyData - date は 'YYYY-MM-DD'
 * @returns {Array<{total: number, days: number}>} 古い月から順に RANGE_MONTHS 件
 */
export function summarizeMonths(dailyData) {
    const monthly = new Map();
    dailyData.forEach((row) => {
        const monthKey = String(row.date).slice(0, 7);
        const value = Number(row.value) || 0;
        const current = monthly.get(monthKey) || { total: 0, days: 0 };
        current.total += value;
        if (value > 0) {
            current.days += 1;
        }
        monthly.set(monthKey, current);
    });
    return buildMonthKeys().map((monthKey) => monthly.get(monthKey) || { total: 0, days: 0 });
}
