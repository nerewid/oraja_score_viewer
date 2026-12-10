// --- localStorage の安全な読み書き ---
// プライベートモード等で localStorage が使えない環境でも例外を投げず、設定の記憶だけをスキップする。

/**
 * 保存済みの値を取得する
 * @param {string} key
 * @returns {string|null} 未保存、または localStorage が使えない場合は null
 */
export function readStorage(key) {
    try {
        return localStorage.getItem(key);
    } catch (error) {
        return null;
    }
}

/**
 * 値を保存する（保存できない環境では黙って無視する）
 * @param {string} key
 * @param {string} value
 */
export function writeStorage(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch (error) {
        // 記憶できないだけで本体の動作には影響しない
    }
}
