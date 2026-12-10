// --- 日付整形の共通ユーティリティ ---

/**
 * Date をローカル時刻の年月日文字列に整形する
 * @param {Date} date
 * @param {string} separator - 区切り文字（既定は "/" → "YYYY/MM/DD"）
 * @returns {string}
 */
export function formatDate(date, separator = '/') {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return [date.getFullYear(), month, day].join(separator);
}
