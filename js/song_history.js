// --- 更新履歴の曲名検索と、曲ごとの履歴表示 ---

import { t } from './i18n.js';
import { INITIAL_CLEAR, BP_NOT_PLAYED } from './constants.js';
import { formatNumber, formatPercent } from './utils/number_format.js';
import { createLampLabel } from './utils/lamp_label.js';

// 入力のたびに絞り込むと重いので、入力が止まってから反映するまでの待ち時間（ミリ秒）
const SEARCH_DEBOUNCE_MS = 150;

// 検索用に表記ゆれを吸収する（全角/半角、大文字/小文字）
function normalize(text) {
    return text.normalize('NFKC').toLowerCase();
}

/**
 * 曲名検索と曲ごとの履歴表示を初期化する。更新履歴を描画するたびに呼ぶ
 * @param {Array<{ date: string, entries: Array<object> }>} days - 日付の新しい順の日別データ
 * @param {{ setItems: (items: Array<Element>) => void }} pagination - ページネーションの操作
 */
export function initializeSongHistory(days, pagination) {
    const content = document.getElementById('paginated-content');
    if (!content) return;

    initializeSearch(content, pagination);
    initializeHistoryDialog(content, days);
}

function initializeSearch(content, pagination) {
    const input = document.getElementById('song-search');
    const countLabel = document.getElementById('song-search-count');
    const emptyMessage = document.getElementById('song-search-empty');
    if (!input) return;

    // 日 → 見出しグループ → 曲 の構造と、検索用に正規化した曲名を先に集めておく
    const sections = Array.from(content.querySelectorAll('.date-section'), (section) => ({
        section,
        groups: Array.from(section.querySelectorAll('.update-group'), (group) => ({
            group,
            items: Array.from(group.querySelectorAll('li.title-item'), (item) => ({
                item,
                title: item.dataset.songTitle,
                searchKey: normalize(item.dataset.songTitle),
            })),
        })),
    }));

    function applyFilter() {
        const query = normalize(input.value.trim());
        const matchedTitles = new Set();
        const matchedSections = [];

        for (const { section, groups } of sections) {
            let sectionMatched = false;
            for (const { group, items } of groups) {
                let groupMatched = false;
                for (const { item, title, searchKey } of items) {
                    const matched = searchKey.includes(query);
                    item.hidden = !matched;
                    if (matched) {
                        groupMatched = true;
                        matchedTitles.add(title);
                    }
                }
                // 該当する曲が無い見出し・日は丸ごと隠す
                group.hidden = !groupMatched;
                sectionMatched = sectionMatched || groupMatched;
            }
            if (sectionMatched) matchedSections.push(section);
        }

        pagination.setItems(matchedSections);
        countLabel.textContent = query ? t('search.matches', { count: formatNumber(matchedTitles.size) }) : '';
        emptyMessage.hidden = matchedSections.length > 0;
    }

    let timer = null;
    input.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(applyFilter, SEARCH_DEBOUNCE_MS);
    });
}

function initializeHistoryDialog(content, days) {
    const dialog = document.getElementById('song-history-dialog');
    if (!dialog || typeof dialog.showModal !== 'function') return;

    // 曲名 → その曲の更新（日付の新しい順）
    const historyByTitle = new Map();
    for (const { date, entries } of days) {
        for (const entry of entries) {
            if (!historyByTitle.has(entry.title)) {
                historyByTitle.set(entry.title, []);
            }
            historyByTitle.get(entry.title).push({ date, ...entry });
        }
    }

    // 曲名のクリックで、その曲の履歴を開く（イベント委譲）
    content.addEventListener('click', (event) => {
        const link = event.target.closest('.song-title-link');
        if (!link) return;
        const title = link.closest('li.title-item').dataset.songTitle;
        renderHistoryRows(historyByTitle.get(title) || []);
        document.getElementById('song-history-title').textContent = title;
        dialog.showModal();
    });

    document.getElementById('song-history-close').addEventListener('click', () => dialog.close());
    // ダイアログの外側（背景）をクリックしたら閉じる
    dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
    });
}

function renderHistoryRows(history) {
    const tbody = document.getElementById('song-history-rows');
    tbody.innerHTML = '';

    for (const entry of history) {
        const tr = document.createElement('tr');
        tr.appendChild(createCell(entry.date, 'date-cell'));

        // ランプ: その日に更新した場合のみ表示
        const lampCell = createCell(entry.clear === INITIAL_CLEAR ? '-' : '');
        if (entry.clear !== INITIAL_CLEAR) {
            lampCell.appendChild(createLampLabel(entry.clear));
        }
        tr.appendChild(lampCell);

        // BP: 変化があれば「前 → 後」、なければその時点の値
        const oldBp = entry.old_bp === BP_NOT_PLAYED ? 'Not Played' : formatNumber(entry.old_bp);
        const newBp = formatNumber(entry.new_bp);
        tr.appendChild(createCell(entry.old_bp === entry.new_bp ? newBp : `${oldBp} → ${newBp}`, 'numeric-cell'));

        // スコア・スコアレート: 伸びた場合のみ
        tr.appendChild(createCell(entry.new_score > entry.old_score
            ? `${formatNumber(entry.old_score)} → ${formatNumber(entry.new_score)}`
            : '-', 'numeric-cell'));
        tr.appendChild(createCell(entry.score_rate ? formatPercent(entry.score_rate) : '-', 'numeric-cell'));

        tbody.appendChild(tr);
    }
}

function createCell(text, className = '') {
    const td = document.createElement('td');
    td.className = className;
    td.textContent = text;
    return td;
}
