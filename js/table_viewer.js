// 難易度表閲覧ページのメインスクリプト
import { t } from './i18n.js';
import { fetchJson, extractTablesArray } from './utils/table_loader.js';
import { compareLevels } from './utils/level-sort.js';
import { formatNumber } from './utils/number_format.js';

// --- グローバル変数 ---
let difficultyTablesConfig = [];

// --- DOM要素への参照 ---
const tableSelect = document.getElementById('table-select');
const loadingArea = document.getElementById('loading-area');
const errorArea = document.getElementById('error-area');
const errorMessage = document.getElementById('error-message');
const tableInfo = document.getElementById('table-info');
const tableTitle = document.getElementById('table-title');
const tableStats = document.getElementById('table-stats');
const tableContainer = document.getElementById('table-container');

// --- 初期化 ---
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await loadDifficultyTables();
    } catch (error) {
        showError(t('table_viewer.error_list_load') + error.message);
    }
});

// --- イベントリスナー ---
tableSelect.addEventListener('change', async (event) => {
    const selectedInternalFileName = event.target.value;

    if (!selectedInternalFileName) {
        hideAllAreas();
        return;
    }

    await displayTable(selectedInternalFileName);
});

// --- 関数定義 ---

/**
 * 難易度表一覧を読み込み、プルダウンに設定する
 */
async function loadDifficultyTables() {
    const url = './raw_difficulty_table_data/difficulty_tables.json';

    try {
        const data = await fetchJson(url, (status) => `HTTP error! status: ${status}`);
        const tables = extractTablesArray(data);

        if (!tables) {
            throw new Error(t('table_viewer.error_list_format'));
        }

        difficultyTablesConfig = tables;

        populateTableSelect();
    } catch (error) {
        console.error('難易度表一覧の読み込みエラー:', error);
        throw error;
    }
}

/**
 * プルダウンに難易度表の選択肢を追加
 */
function populateTableSelect() {
    // デフォルトオプション以外をクリア
    tableSelect.innerHTML = `<option value="">${t('table_viewer.select_placeholder')}</option>`;

    difficultyTablesConfig.forEach(table => {
        const option = document.createElement('option');
        option.value = table.internalFileName;
        option.textContent = table.tableFullName;
        tableSelect.appendChild(option);
    });
}

/**
 * 選択された難易度表のデータを読み込み、テーブルとして表示
 */
async function displayTable(internalFileName) {
    hideAllAreas();
    showLoading();

    try {
        // 難易度表の設定を取得
        const tableConfig = difficultyTablesConfig.find(t => t.internalFileName === internalFileName);
        if (!tableConfig) {
            throw new Error(t('table_viewer.error_config_missing'));
        }

        // 難易度表データを読み込み
        const tableData = await loadTableData(internalFileName);

        if (!tableData.songs || !Array.isArray(tableData.songs)) {
            throw new Error(t('table_viewer.error_data_format'));
        }

        // ソート（levels配列が定義されていればその順序、なければ自動ソート）
        const sortedSongs = sortByLevels(tableData.songs, tableConfig.levels);

        // テーブル情報を表示
        showTableInfo(tableConfig, sortedSongs);

        // テーブルを生成
        generateTable(sortedSongs, tableConfig);

        hideLoading();
    } catch (error) {
        console.error('難易度表の表示エラー:', error);
        hideLoading();
        showError(t('table_viewer.error_display') + error.message);
    }
}

/**
 * 難易度表データを読み込む
 */
async function loadTableData(internalFileName) {
    const url = `./raw_difficulty_table_data/${internalFileName}.json`;

    try {
        return await fetchJson(url, (status) => `HTTP error! status: ${status}`);
    } catch (error) {
        console.error(`楽曲データの読み込みエラー (${url}):`, error);
        throw error;
    }
}

/**
 * 楽曲をレベル順にソート
 */
function sortByLevels(songs, predefinedLevels) {
    if (predefinedLevels && Array.isArray(predefinedLevels)) {
        // predefinedLevelsの順序でソート
        return songs.slice().sort((a, b) => {
            const indexA = predefinedLevels.indexOf(a.level);
            const indexB = predefinedLevels.indexOf(b.level);

            // レベルが見つからない場合は最後に配置
            if (indexA === -1 && indexB === -1) return 0;
            if (indexA === -1) return 1;
            if (indexB === -1) return -1;

            return indexA - indexB;
        });
    } else {
        // 従来の自動ソート（数値優先、その後文字列）
        return songs.slice().sort((a, b) => compareLevels(a.level, b.level));
    }
}

/**
 * テーブル情報を表示
 */
function showTableInfo(tableConfig, songs) {
    tableTitle.textContent = tableConfig.tableFullName;

    // レベルごとの曲数を集計
    const levelCounts = new Map();
    songs.forEach(song => {
        const count = levelCounts.get(song.level) || 0;
        levelCounts.set(song.level, count + 1);
    });

    tableStats.textContent = t('table_viewer.stats', { count: formatNumber(songs.length), levels: formatNumber(levelCounts.size) });
    tableInfo.classList.remove('hidden');
}

/**
 * テーブルを生成して表示
 */
function generateTable(songs, tableConfig) {
    const shortName = tableConfig.shortName || '';

    // レベルごとにグループ化
    const groupedByLevel = new Map();
    songs.forEach(song => {
        if (!groupedByLevel.has(song.level)) {
            groupedByLevel.set(song.level, []);
        }
        groupedByLevel.get(song.level).push(song);
    });

    let html = '<table class="data-table difficulty-table">';
    html += '<colgroup><col><col class="artist-col"><col class="url-col"><col class="url-col"></colgroup>';
    html += '<thead><tr>';
    html += '<th>Title</th>';
    html += '<th>Artist</th>';
    html += '<th class="url-cell">BMS URL</th>';
    html += '<th class="url-cell">Chart URL</th>';
    html += '</tr></thead>';
    html += '<tbody>';

    groupedByLevel.forEach((songsInLevel, level) => {
        const displayLevel = shortName + level;

        // レベルヘッダー行（2段目のヘッダー）
        html += `<tr class="level-header">`;
        html += `<th colspan="4">${escapeHtml(displayLevel)}</th>`;
        html += `</tr>`;

        // そのレベルの楽曲行
        songsInLevel.forEach((song) => {
            // Title（site_url優先、なければstellabms IRのチャートページへのリンク）
            const titleUrl = song.site_url || (song.md5 ? `https://ir.stellabms.xyz/charts/${song.md5}` : '');
            const title = escapeHtml(song.title);

            html += '<tr>';
            html += `<td class="title-cell">${titleUrl ? externalLink(titleUrl, title) : title}</td>`;
            html += `<td class="artist-cell">${escapeHtml(song.artist || '')}</td>`;
            html += urlCell(song.url);      // BMS URL
            html += urlCell(song.url_diff); // Chart URL
            html += '</tr>';
        });
    });

    html += '</tbody></table>';
    tableContainer.innerHTML = html;
}

/**
 * 別タブで開く外部リンクのHTMLを生成する
 * @param {string} url - リンク先（エスケープ前）
 * @param {string} innerHtml - リンクの中身（エスケープ済みHTML）
 */
function externalLink(url, innerHtml) {
    return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${innerHtml}</a>`;
}

/**
 * URLリンクセル（🔗 または「-」）のHTMLを生成する
 */
function urlCell(url) {
    return `<td class="url-cell">${url ? externalLink(url, '🔗') : '-'}</td>`;
}

/**
 * HTMLエスケープ
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * ローディング表示
 */
function showLoading() {
    loadingArea.classList.remove('hidden');
}

/**
 * ローディング非表示
 */
function hideLoading() {
    loadingArea.classList.add('hidden');
}

/**
 * エラー表示
 */
function showError(message) {
    errorMessage.textContent = message;
    errorArea.classList.remove('hidden');
}

/**
 * すべてのエリアを非表示
 */
function hideAllAreas() {
    loadingArea.classList.add('hidden');
    errorArea.classList.add('hidden');
    tableInfo.classList.add('hidden');
    tableContainer.innerHTML = '';
}
