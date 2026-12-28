// --- 数値整形の共通ユーティリティ（画面に出す数値はすべてここを通す） ---

/**
 * 整数を3桁区切りにする（例: 12345 → "12,345"）。表示言語によらず同じ形式
 * @param {number} value
 * @returns {string}
 */
export function formatNumber(value) {
    return Number(value).toLocaleString('en-US');
}

/**
 * 百分率を小数2桁で表す（例: 80 → "80.00%"）
 * @param {number|string} percent - 0〜100
 * @returns {string}
 */
export function formatPercent(percent) {
    return `${Number(percent).toFixed(2)}%`;
}
