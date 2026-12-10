import { INITIAL_CLEAR, UNIX_TO_MS } from './constants.js';
import { shiftUnixSeconds } from './utils/day_boundary.js';
import { formatDate } from './utils/date_format.js';

/**
 * sha256とdateの組み合わせキーを生成する
 */
function compositeKey(sha256, date) {
    return `${sha256}-${date}`;
}

/**
 * scorelogの1行をパースして必要なフィールドを返す
 */
function parseScorelogRow(row) {
    return {
        clear: String(row.clear),
        oldClear: String(row.oldclear),
        oldBp: parseInt(row.oldminbp),
        newBp: parseInt(row.minbp),
        oldScore: parseInt(row.oldscore),
        score: parseInt(row.score),
    };
}

/**
 * 既存の曲データにスコアログのエントリを反映して更新する
 */
function updateSongData(existingData, parsed) {
    // clearを更新（oldclear != clearの場合のみ、より大きい値で更新）
    if (parsed.oldClear !== parsed.clear && parseInt(parsed.clear) > parseInt(existingData.clear)) {
        existingData.clear = parsed.clear;
    }

    // old_bpとnew_bpを更新（oldminbp != minbpの場合のみ、old_bpはより大きい値、new_bpはより小さい値で更新）
    if (parsed.oldBp !== parsed.newBp) {
        if (parsed.oldBp > existingData.old_bp) {
            existingData.old_bp = parsed.oldBp;
        }
        if (parsed.newBp < existingData.new_bp) {
            existingData.new_bp = parsed.newBp;
        }
    }

    // old_scoreとnew_scoreを更新（old_scoreはより小さい値=開始時点、new_scoreはより大きい値=最終結果）
    if (parsed.oldScore < existingData.old_score) {
        existingData.old_score = parsed.oldScore;
    }
    if (parsed.score > existingData.new_score) {
        existingData.new_score = parsed.score;
    }
}

/**
 * scorelogの記録から、日付 → 曲名 → 更新内容 のオブジェクトを作成する
 * @param {Array<object>} scorelogEntries - findScoresBySha256s が返す、曲名付きのscorelog行
 * @returns {object}
 */
export function createJsonFromScoreLogs(scorelogEntries) {
    // 同じ譜面・同じ時刻の記録が複数ある場合は、最後の1件だけを使う
    const uniqueEntries = new Map();
    for (const entry of scorelogEntries) {
        uniqueEntries.set(compositeKey(entry.sha256, entry.date), entry);
    }

    const jsonOutput = new Map();
    for (const entry of uniqueEntries.values()) {
        const parsed = parseScorelogRow(entry);

        // ランプ・BP・スコアがすべて変わらない場合のみスキップ
        if (parsed.oldClear === parsed.clear && parsed.oldBp === parsed.newBp && parsed.oldScore === parsed.score) {
            continue;
        }

        const formattedDate = formatDate(new Date(shiftUnixSeconds(entry.date) * UNIX_TO_MS));
        if (!jsonOutput.has(formattedDate)) {
            jsonOutput.set(formattedDate, new Map());
        }

        const dateMap = jsonOutput.get(formattedDate);
        if (!dateMap.has(entry.title)) {
            dateMap.set(entry.title, {
                clear: INITIAL_CLEAR,
                old_bp: parsed.oldBp,
                new_bp: parsed.newBp,
                old_score: parsed.oldScore,
                new_score: parsed.score,
                sha256: entry.sha256
            });
        }

        updateSongData(dateMap.get(entry.title), parsed);
    }

    // MapからObjectに変換して返す
    return Object.fromEntries(
        Array.from(jsonOutput, ([date, titleMap]) => [date, Object.fromEntries(titleMap)])
    );
}
