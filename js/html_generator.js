import { generateNotesData } from './heatmap_data.js';
import { scoreDbData, sqlPromise } from './db_uploader.js';
import { t } from './i18n.js';
import { CLEAR_STATUS, INITIAL_CLEAR } from './constants.js';
import { splitIntoChunks, createPlaceholders } from './utils/sql-chunker.js';

// 事前コンパイル済みテンプレートの名前（js/template.precompiled.js が window.nunjucksPrecompiled に登録する）
const TEMPLATE_NAME = 'template.njk';

/**
 * 更新履歴のデータから、Score Log Viewer に表示するHTMLを生成する
 * @param {object} jsonOutput - 日付 → 曲名 → 更新内容 のオブジェクト
 * @returns {Promise<string>} 生成されたHTML文字列
 */
export async function generateHtmlFromJson(jsonOutput) {
    try {
        // テンプレートは事前コンパイル済みのものを使う。ブラウザ上でコンパイルすると new Function() が使われ、
        // CSP に 'unsafe-eval' が必要になるため（js/template.njk を編集したら npm run build:template で再生成する）
        const environment = new nunjucks.Environment(new nunjucks.PrecompiledLoader(window.nunjucksPrecompiled));
        const template = environment.getTemplate(TEMPLATE_NAME);

        // JSONデータのキー（日付）を降順にソート
        const sortedDates = Object.keys(jsonOutput).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
        // ソートされた日付に基づいて、表示するデータを整形
        const sortedJsonOutputWithKeys = sortedDates.map(date => {
            // フィルタ前の全タイトル
            const allTitles = Object.keys(jsonOutput[date])
                .map(title => ({ title: title, data: jsonOutput[date][title] }));
            // ランプ/BPセクション用（スコアのみ変更の曲を除外）
            const titles = allTitles
                .filter(t => t.data.clear !== INITIAL_CLEAR || t.data.old_bp !== t.data.new_bp)
                .sort((a, b) => parseInt(b.data.clear) - parseInt(a.data.clear));
            return { date, titles, allTitles };
        });
        // SQL.jsを初期化（db_uploader.jsで初期化済みのPromiseを再利用）
        const SQL = await sqlPromise;
        // スコアデータベースをUint8Arrayから初期化
        const scoreDb = new SQL.Database(new Uint8Array(scoreDbData));
        let html;
        try {
            // 日別ノーツ数を、更新履歴の日付表記（YYYY/MM/DD）をキーとするオブジェクトに変換
            const notesMap = Object.fromEntries(
                generateNotesData(scoreDb).map(item => [item.date.replace(/-/g, "/"), item.value])
            );

            // スコア更新用にノーツ数を取得
            const allSha256s = [...new Set(
                sortedJsonOutputWithKeys.flatMap(d => d.allTitles.map(t => t.data.sha256)).filter(Boolean)
            )];
            const songNotesMap = querySongNotesMap(scoreDb, allSha256s);

            // 各日付にscore_updatesを追加
            for (const dateData of sortedJsonOutputWithKeys) {
                dateData.score_updates = dateData.allTitles
                    .filter(t => t.data.new_score > t.data.old_score)
                    .map(t => {
                        const notes = songNotesMap.get(t.data.sha256) || 0;
                        const scoreRate = notes > 0 ? (t.data.new_score / (notes * 2) * 100) : null;
                        return {
                            title: t.title,
                            old_score: t.data.old_score,
                            new_score: t.data.new_score,
                            score_rate: scoreRate !== null ? scoreRate.toFixed(2) : null
                        };
                    })
                    .sort((a, b) => (parseFloat(b.score_rate) || 0) - (parseFloat(a.score_rate) || 0));
                // allTitlesはテンプレートに不要なので削除
                delete dateData.allTitles;
            }

            // テンプレートにデータを渡してHTMLをレンダリング
            const i18n = {
                history: t('template.history'),
                downloadJson: t('template.download_json'),
                bpOnly: t('template.bp_only'),
                newClear: t('template.new_clear'),
                daysPerPage: t('template.days_per_page'),
                scoreUpdate: t('template.score_update'),
            };
            html = template.render({ clear_info: sortedJsonOutputWithKeys, clear_status: CLEAR_STATUS, notes: notesMap, i18n: i18n });
        } finally {
            scoreDb.close(); // メモリリーク防止のため確実にクローズ
        }
        return html; // 生成されたHTMLを返す
    } catch (nunjucksError) {
        // テンプレートの描画エラーをコンソールに出力し、エラーメッセージを含むHTMLを返す
        console.error("Nunjucks template error:", nunjucksError);
        return `<div style="color: red;">Nunjucks template error: ${nunjucksError.message}</div>`;
    }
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