// --- データ処理中のローディング表示・エラー表示（index.html 用） ---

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
 * ローディング表示を開始する
 * @param {string} message - 表示するメッセージ
 * @param {number} progress - 進捗率（0-100）
 * @returns {Promise<void>} 画面に表示されたら解決する
 */
export function showLoading(message, progress = 0) {
    document.getElementById("loading-message").textContent = message;
    document.getElementById("loading-progress").style.width = `${progress}%`;
    document.getElementById("loading-display").classList.remove("hidden");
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
 * ローディング表示を非表示にする
 */
export function hideLoading() {
    const loadingDisplay = document.getElementById("loading-display");
    if (loadingDisplay) {
        loadingDisplay.classList.add("hidden");
    }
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
 * データ処理の失敗時に、ローディングを止めてアップロード領域を戻し、エラーを表示する
 * @param {Error} error
 */
export function showProcessError(error) {
    hideLoading();
    document.getElementById("upload-area").classList.remove("hidden");
    showError(error.message || t('alert.process_error'), error.stack);
}
