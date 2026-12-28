// --- ランプ名と色見本（凡例・曲ごとの履歴で共通） ---

import { CLEAR_STATUS } from '../constants.js';

/**
 * 色見本の付いたランプ名を生成する
 * @param {string} clearCode - CLEAR_STATUS のキー
 * @returns {HTMLSpanElement}
 */
export function createLampLabel(clearCode) {
    const label = document.createElement('span');
    label.className = 'lamp-label';
    const swatch = document.createElement('span');
    swatch.className = 'lamp-swatch';
    swatch.style.backgroundColor = CLEAR_STATUS[clearCode]?.color || '';
    label.append(swatch, CLEAR_STATUS[clearCode]?.name || clearCode);
    return label;
}
