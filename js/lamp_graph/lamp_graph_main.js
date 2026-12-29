// --- メインロジック（統合・初期化）---

import { t } from '../i18n.js';
import { scoreDbData } from '../db_uploader.js';
import {
    initializeSQL,
    initializeMd5Map,
    loadDifficultyTables,
    loadSongData,
    processSongScores,
    getDifficultyTablesConfig,
    isSQLInitialized
} from './lamp_graph_data.js';
import { renderLampLegend, displayLampGraphs, displaySongList } from './lamp_graph_renderer.js';
import { populateDifficultySelect, setupEventListeners, getDOMElements } from './lamp_graph_ui.js';
import { logger } from '../utils/logger.js';

// 現在選択中の集計データ（モジュールスコープ）
let currentAggregatedData = null;
let currentShortName = null;

// 現在の選択のまま集計し直す関数。Lamp Viewer を一度も開いていない間は null
let refreshCurrentSelection = null;

/**
 * 難易度表選択時のメイン処理
 * @param {string} selectedInternalFileName - 選択された難易度表のファイル名
 * @param {number} selectedLnModeValue - LNモード値
 */
async function processDifficultyTableSelection(selectedInternalFileName, selectedLnModeValue) {
    const { difficultyTableSelect, lampGraphArea, songListArea } = getDOMElements();

    lampGraphArea.innerHTML = `<p>${t('lamp.loading')}</p>`;
    songListArea.innerHTML = '';

    if (!selectedInternalFileName) {
        lampGraphArea.innerHTML = '';
        return;
    }

    // score.db と SQL.js の準備ができていなければ、理由を表示して選択を戻す
    let notReadyMessage = null;
    if (!scoreDbData) {
        notReadyMessage = t('lamp.load_score_first');
    } else if (!isSQLInitialized()) {
        notReadyMessage = t('lamp.sql_not_ready');
    }
    if (notReadyMessage) {
        lampGraphArea.innerHTML = `<p class="message-error">${notReadyMessage}</p>`;
        if (difficultyTableSelect) {
            difficultyTableSelect.value = '';
        }
        return;
    }

    try {
        // 1. 選択された難易度表に対応する楽曲リストJSONを読み込む
        const songListData = await loadSongData(selectedInternalFileName);

        const songs = songListData?.songs;
        const shortName = songListData?.shortName;
        if (!Array.isArray(songs)) {
            throw new Error(t('lamp.invalid_song_data', { file: selectedInternalFileName }));
        }

        // 2. 楽曲リストとスコアDBを突き合わせて処理・集計
        const { aggregatedData } = await processSongScores(songs, selectedLnModeValue);

        // 2.5. 選択された難易度表のlevels配列を取得
        const difficultyTablesConfig = getDifficultyTablesConfig();
        const tableConfig = difficultyTablesConfig.find(t => t.internalFileName === selectedInternalFileName);
        const predefinedLevels = tableConfig?.levels;

        // 3. 集計結果を帯グラフとして表示
        displayLampGraphs(aggregatedData, shortName, predefinedLevels, lampGraphArea);

        // 4. クリック時に参照する集計データを保持
        currentAggregatedData = aggregatedData;
        currentShortName = shortName;

    } catch (error) {
        console.error('難易度表データの処理中にエラーが発生しました:', error);
        lampGraphArea.innerHTML = `<p class="message-error">${t('lamp.process_error')}${error.message}</p>`;
        currentAggregatedData = null;
    }
}


/**
 * アプリケーションの初期化関数
 */
async function initializeApp() {
    const { difficultyTableSelect, lampGraphArea, songListArea } = getDOMElements();

    renderLampLegend(document.getElementById('lamp-legend'));

    // 状態をリセット
    lampGraphArea.innerHTML = '';
    songListArea.innerHTML = '';
    if(difficultyTableSelect) difficultyTableSelect.innerHTML = '<option value="">---</option>';

    // 0. sql.jsの初期化
    try {
        await initializeSQL();
    } catch (error) {
        console.error("SQL.js の初期化に失敗しました:", error);
        return;
    }

    // 1. Md5 -> Sha256 Mapを作成
    try {
        initializeMd5Map();
    } catch (error) {
        console.error("Md5Tosha256Mapの作成中にエラー:", error);
    }

    // 2. 難易度表データを読み込み、プルダウンを生成
    try {
        const difficultyTables = await loadDifficultyTables();
        populateDifficultySelect(difficultyTables);
        logger.debug("難易度表プルダウン生成完了");
    } catch(error) {
        console.error("難易度表データの読み込みまたはプルダウン生成に失敗:", error);
        if (difficultyTableSelect) {
            difficultyTableSelect.innerHTML = `<option value="">${t('lamp.table_load_error')}</option>`;
        }
    }

    // 3. イベントリスナーを設定
    refreshCurrentSelection = setupEventListeners(
        processDifficultyTableSelection,
        (level, clearStatus) => {
            if (currentAggregatedData) {
                const { songListArea } = getDOMElements();
                displaySongList(level, clearStatus, currentAggregatedData, currentShortName, songListArea);
            }
        }
    );

    logger.debug("アプリケーションの初期化が完了しました。");
}


// --- 実行 ---

// プレイヤーを変えたときなど、DB が処理し直されたら、選択中の難易度表を新しいデータで描き直す
document.addEventListener('data-processed', () => {
    if (!refreshCurrentSelection) return;
    initializeMd5Map();
    refreshCurrentSelection();
});

document.addEventListener('DOMContentLoaded', () => {
    const tabBButton = document.querySelector('#tab-buttons button[data-tab="tabB"]');

    if (tabBButton) {
        const initializeAppOnce = () => {
            initializeApp();
            tabBButton.removeEventListener('click', initializeAppOnce);
        };
        tabBButton.addEventListener('click', initializeAppOnce);
    } else {
        console.error("data-tab='tabB' を持つボタン要素が見つかりません。");
    }
});
