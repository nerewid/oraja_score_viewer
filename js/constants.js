// --- 共有定数定義 ---

// クリアランプの定義（全モジュール共通）。グラフ・凡例・履歴の色はすべてここから取る
export const CLEAR_STATUS = {
    "10": { "name": "Max", "color": "rgba(255, 215, 0, 0.8)" },
    "9": { "name": "Perfect", "color": "rgba(173, 255, 47, 0.8)" },
    "8": { "name": "FullCombo", "color": "rgba(0, 255, 255, 0.8)" },
    "7": { "name": "ExHard", "color": "rgba(255, 165, 0, 0.8)" },
    "6": { "name": "Hard", "color": "rgba(192, 0, 0, 0.8)" },
    "5": { "name": "Normal", "color": "rgba(135, 206, 235, 0.8)" },
    "4": { "name": "Easy", "color": "rgba(0, 128, 0, 0.8)" },
    "3": { "name": "LightAssistEasy", "color": "rgba(255, 192, 203, 0.8)" },
    "2": { "name": "AssistEasy", "color": "rgba(128, 0, 128, 0.8)" },
    "1": { "name": "Failed", "color": "rgba(128, 0, 0, 0.8)" },
    "0": { "name": "NoPlay", "color": "rgba(32, 32, 32, 0.8)" },
    "-1": { "name": "No Chart", "color": "rgba(0, 0, 0, 0.8)" }
};

// クリアステータスの描画順
export const CLEAR_STATUS_ORDER = ["10", "9", "8", "7", "6", "5", "4", "3", "2", "1", "0", "-1"];

// BP未プレイを示す値（SQLiteの最大int値）
export const BP_NOT_PLAYED = 2147483647;

// SQLiteのIN句パラメータ制限数
export const BATCH_SIZE = 999;

// 初期クリアステータス（未プレイ / No Chart）
export const INITIAL_CLEAR = "-1";

// Unix秒 → JavaScriptミリ秒の変換係数
export const UNIX_TO_MS = 1000;

// Cal-Heatmapの表示設定
export const HEATMAP_CONFIG = {
    RANGE_MONTHS: 13,      // 表示する月数
    SUMMARY_MONTHS: 12,    // 見出しの合計・プレー日数に含める月数（当月を含む直近ぶん）
    DOMAIN_GUTTER: 4,
    NOTES_LIMIT: 150000,
    PROGRESS_LIMIT: 20,
    // [少ない日, 多い日] の色。暗い背景に合わせて、量が多いほど明るくする
    NOTES_COLORS: ['#1d4a34', '#5fe3a1'],
    PROGRESS_COLORS: ['#3a2f66', '#b9a2ff'],
};
