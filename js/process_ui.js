// --- データ処理中のローディング表示・エラー表示（index.html 用） ---

import { t } from './i18n.js';

/**
 * ローディング表示を開始する
 * @param {string} message - 表示するメッセージ
 * @param {number} progress - 進捗率（0-100）
 */
export function showLoading(message, progress = 0) {
    document.getElementById("loading-message").textContent = message;
    document.getElementById("loading-progress").style.width = `${progress}%`;
    document.getElementById("loading-display").classList.remove("hidden");
}

/**
 * ローディング表示のメッセージと進捗率を更新する
 * @param {string} message - 表示するメッセージ
 * @param {number} progress - 進捗率（0-100）
 */
export function updateLoading(message, progress) {
    const loadingMessage = document.getElementById("loading-message");
    const loadingProgress = document.getElementById("loading-progress");

    if (loadingMessage) loadingMessage.textContent = message;
    if (loadingProgress) loadingProgress.style.width = `${progress}%`;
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
