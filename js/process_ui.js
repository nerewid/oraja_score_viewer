// --- 画面の切り替えと、データ処理中のローディング表示・エラー表示（index.html 用） ---

import { t } from './i18n.js';

// 描画を待つ上限（ミリ秒）。タブが裏にあると requestAnimationFrame が呼ばれないため、処理が止まらないようにする
const PAINT_TIMEOUT_MS = 100;

/**
 * 直前の画面の変更が描画されるまで待つ。
 * DB の検索や集計は同期処理で、続けて実行すると画面が更新されないため、区切りごとに呼ぶ
 * @returns {Promise<void>}
 */
function waitForPaint() {
    return new Promise((resolve) => {
        const timer = setTimeout(resolve, PAINT_TIMEOUT_MS);
        requestAnimationFrame(() => {
            clearTimeout(timer);
            // requestAnimationFrame は描画の直前に呼ばれるため、描画後のタスクで再開する
            setTimeout(resolve, 0);
        });
    });
}

/**
 * 表示する画面を切り替える。何を表示するかは style.css の「画面の切り替え」で決まる
 * @param {'upload'|'loading'|'results'} screen
 */
export function showScreen(screen) {
    document.body.dataset.screen = screen;
}

/**
 * 処理中の画面に切り替え、ローディング表示を開始する
 * @param {string} message - 表示するメッセージ
 * @param {number} progress - 進捗率（0-100）
 * @returns {Promise<void>} 画面に表示されたら解決する
 */
export function showLoading(message, progress = 0) {
    document.getElementById("loading-message").textContent = message;
    document.getElementById("loading-progress").style.width = `${progress}%`;
    // 前回のエラーを残さない
    document.getElementById("error-display").classList.add("hidden");
    showScreen('loading');
    return waitForPaint();
}

/**
 * ローディング表示のメッセージと進捗率を更新する
 * @param {string} message - 表示するメッセージ
 * @param {number} progress - 進捗率（0-100）
 * @returns {Promise<void>} 画面に表示されたら解決する
 */
export function updateLoading(message, progress) {
    const loadingMessage = document.getElementById("loading-message");
    const loadingProgress = document.getElementById("loading-progress");

    if (loadingMessage) loadingMessage.textContent = message;
    if (loadingProgress) loadingProgress.style.width = `${progress}%`;
    return waitForPaint();
}

/**
 * エラーメッセージを表示する
 * @param {string} message - エラーメッセージ
 * @param {string} [stack] - スタックトレース
 */
function showError(message, stack) {
    const errorDisplay = document.getElementById("error-display");
    const errorDetails = document.getElementById("error-details");

    document.getElementById("error-message").textContent = message;

    if (stack) {
        document.getElementById("error-stack").textContent = stack;
        errorDetails.style.display = 'block';
    } else {
        errorDetails.style.display = 'none';
    }

    errorDisplay.classList.remove("hidden");

    // 閉じるボタンは複製で置き換え、前回登録したリスナーが残らないようにする
    const closeBtn = document.getElementById("error-close");
    const newCloseBtn = closeBtn.cloneNode(true);
    closeBtn.parentNode.replaceChild(newCloseBtn, closeBtn);

    newCloseBtn.addEventListener("click", () => {
        errorDisplay.classList.add("hidden");
    });
}

/**
 * データ処理の失敗時に、読み込み画面に戻してエラーを表示する
 * @param {Error} error
 */
export function showProcessError(error) {
    showScreen('upload');
    showError(error.message || t('alert.process_error'), error.stack);
}
