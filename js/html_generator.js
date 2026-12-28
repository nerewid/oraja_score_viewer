import { generateNotesData } from './heatmap_data.js';
import { scoreDbData, sqlPromise } from './db_uploader.js';
import { t } from './i18n.js';
import { CLEAR_STATUS, INITIAL_CLEAR, BP_NOT_PLAYED } from './constants.js';
import { splitIntoChunks, createPlaceholders } from './utils/sql-chunker.js';
import { formatNumber, formatPercent } from './utils/number_format.js';

// 事前コンパイル済みテンプレートの名前（js/template.precompiled.js が window.nunjucksPrecompiled に登録する）
const TEMPLATE_NAME = 'template.njk';

/**
 * 更新履歴のデータから、Score Log Viewer に表示するHTMLと、曲ごとの履歴表示に使う日別データを生成する
 * @param {object} jsonOutput - 日付 → 曲名 → 更新内容 のオブジェクト
 * @returns {Promise<{ html: string, days: Array<{ date: string, entries: Array<object> }> }>}
 *   days は日付の新しい順。entries はその日に更新があった曲（スコアレート付き）
 */
export async function generateScoreLogView(jsonOutput) {
    try {
        // テンプレートは事前コンパイル済みのものを使う。ブラウザ上でコンパイルすると new Function() が使われ、
        // CSP に 'unsafe-eval' が必要になるため（js/template.njk を編集したら npm run build:template で再生成する）
        const environment = new nunjucks.Environment(new nunjucks.PrecompiledLoader(window.nunjucksPrecompiled));
        const template = environment.getTemplate(TEMPLATE_NAME);

        const sortedDates = Object.keys(jsonOutput).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

        // db_uploader.jsで初期化済みのPromiseを再利用し、score.db を開く
        const SQL = await sqlPromise;
        const scoreDb = new SQL.Database(new Uint8Array(scoreDbData));
        let notesByDate;
        let songNotesMap;
        try {
            // 日別ノーツ数を、更新履歴の日付表記（YYYY/MM/DD）をキーとするオブジェクトに変換
            notesByDate = Object.fromEntries(
                generateNotesData(scoreDb).map(item => [item.date.replace(/-/g, "/"), item.value])
            );
            // スコアレートの計算に使う、譜面ごとのノーツ数
            const allSha256s = [...new Set(
                sortedDates.flatMap(date => Object.values(jsonOutput[date]).map(data => data.sha256)).filter(Boolean)
            )];
            songNotesMap = querySongNotesMap(scoreDb, allSha256s);
        } finally {
            scoreDb.close(); // メモリリーク防止のため確実にクローズ
        }

        const days = sortedDates.map(date => ({
            date,
            entries: Object.entries(jsonOutput[date]).map(([title, data]) => {
                const notes = songNotesMap.get(data.sha256) || 0;
                const improved = data.new_score > data.old_score;
                return {
                    title,
                    clear: data.clear,
                    old_bp: data.old_bp,
                    new_bp: data.new_bp,
                    old_score: data.old_score,
                    new_score: data.new_score,
                    // スコアが伸びた場合のみ、小数2桁の文字列で持つ
                    score_rate: improved && notes > 0 ? (data.new_score / (notes * 2) * 100).toFixed(2) : null
                };
            })
        }));

        const html = template.render({
            days: days.map(day => ({ date: day.date, notes: formatDayNotes(notesByDate[day.date]), groups: buildGroups(day.entries) })),
            i18n: {
                history: t('template.history'),
                downloadJson: t('template.download_json'),
                daysPerPage: t('template.days_per_page'),
                searchPlaceholder: t('search.placeholder'),
                searchNoMatch: t('search.no_match'),
                showSongHistory: t('history.show'),
                close: t('button.close'),
                colDate: t('history.col_date'),
                colLamp: t('history.col_lamp'),
                colBp: t('history.col_bp'),
                colScore: t('history.col_score'),
                colRate: t('history.col_rate'),
            }
        });
        return { html, days };
    } catch (nunjucksError) {
        // テンプレートの描画エラーをコンソールに出力し、エラーメッセージを含むHTMLを返す
        console.error("Nunjucks template error:", nunjucksError);
        return { html: `<div class="message-error">Nunjucks template error: ${nunjucksError.message}</div>`, days: [] };
    }
}

// 日付の見出しに出す打鍵数。player テーブルに記録が無い日は出さない
function formatDayNotes(notes) {
    return notes === undefined ? null : `${formatNumber(notes)} ${t('heatmap.unit_notes')}`;
}

/**
 * 1日ぶんの更新を、表示する見出し（新規ランプごと → BP更新のみ → スコア更新）のグループに分ける
 * @param {Array<object>} entries - その日に更新があった曲
 * @returns {Array<{ label: string, color: string|null, items: Array<{ title: string, label: string, oldValue: string, newValue: string, rate?: string|null }> }>}
 */
function buildGroups(entries) {
    const groups = [];

    // ランプまたはBPが変わった曲を、ランプの高い順に（スコアのみ更新の曲はここには出さない）
    const lampOrBpUpdates = entries
        .filter(entry => entry.clear !== INITIAL_CLEAR || entry.old_bp !== entry.new_bp)
        .sort((a, b) => parseInt(b.clear) - parseInt(a.clear));
    let currentClear = null;
    for (const entry of lampOrBpUpdates) {
        if (entry.clear !== currentClear) {
            currentClear = entry.clear;
            groups.push(entry.clear === INITIAL_CLEAR
                ? { label: t('template.bp_only'), color: null, items: [] }
                : { label: t('template.new_clear') + CLEAR_STATUS[entry.clear].name, color: CLEAR_STATUS[entry.clear].color, items: [] });
        }
        groups[groups.length - 1].items.push({
            title: entry.title,
            label: 'BP',
            oldValue: entry.old_bp !== BP_NOT_PLAYED ? formatNumber(entry.old_bp) : 'Not Played',
            newValue: formatNumber(entry.new_bp)
        });
    }

    // スコアが伸びた曲を、スコアレートの高い順に
    const scoreUpdates = entries
        .filter(entry => entry.new_score > entry.old_score)
        .sort((a, b) => (parseFloat(b.score_rate) || 0) - (parseFloat(a.score_rate) || 0));
    if (scoreUpdates.length > 0) {
        groups.push({
            label: t('template.score_update'),
            color: null,
            items: scoreUpdates.map(entry => ({
                title: entry.title,
                label: 'Score',
                oldValue: formatNumber(entry.old_score),
                newValue: formatNumber(entry.new_score),
                rate: entry.score_rate && formatPercent(entry.score_rate)
            }))
        });
    }
    return groups;
}

/**
 * SHA256リストからノーツ数を一括取得する
 * @param {object} db - score.dbのSQL.jsインスタンス
 * @param {Array<string>} sha256List - SHA256ハッシュの配列
 * @returns {Map<string, number>} SHA256をキー、ノーツ数を値とするMap
 */
function querySongNotesMap(db, sha256List) {
    const notesMap = new Map();
    for (const chunk of splitIntoChunks(sha256List)) {
        const placeholders = createPlaceholders(chunk.length);
        const stmt = db.prepare(`SELECT sha256, notes FROM score WHERE sha256 IN (${placeholders})`);
        stmt.bind(chunk);
        while (stmt.step()) {
            const row = stmt.getAsObject();
            notesMap.set(row.sha256, row.notes);
        }
        stmt.free();
    }
    return notesMap;
}