// --- ヒートマップ（Cal-Heatmap）と月別サマリの描画 ---
import { scoreDbData, scorelogDbData } from './db_uploader.js';
import { t } from './i18n.js';
import { HEATMAP_CONFIG } from './constants.js';
import { generateHeatmapData, summarizeMonths } from './heatmap_data.js';
import { readStorage, writeStorage } from './utils/storage.js';
import { formatNumber } from './utils/number_format.js';

// 描画済みヒートマップの設定。言語切り替え時の再描画に使う
const heatmapSections = new Map();

// 描画済みの CalHeatmap（要素のID → インスタンス）。集計し直すときに片付ける
const calendars = new Map();

// 月別グラフの開閉状態を記憶するlocalStorageキーの接頭辞
const MONTHLY_STORAGE_PREFIX = 'heatmapMonthly:';

// 月別グラフの列をヒートマップの月カラムに揃えるため、描画済みSVGから実寸を読む
function readColumnLayout(elementId) {
    const domains = document.querySelectorAll(`#${elementId} .ch-domain`);
    if (domains.length === 0) {
        return null;
    }
    const width = parseFloat(domains[0].getAttribute('width'));
    return Number.isFinite(width) ? { count: domains.length, width } : null;
}

// 見出し行（ラベル・合計・トグル）と月別グラフを描画する
function renderSummary(config) {
    const { sectionKey, elementId, labelKey, unitKey, data, colors, showPlayDays } = config;
    const header = document.getElementById(`${elementId}-pre`);
    const panel = document.getElementById(`${elementId}-monthly`);
    if (!header || !panel) {
        return;
    }

    const rows = summarizeMonths(data);
    // 合計は直近12ヶ月ぶん。ヒートマップと月別グラフには、その前の月も表示する
    const summaryRows = rows.slice(-HEATMAP_CONFIG.SUMMARY_MONTHS);
    const total = summaryRows.reduce((sum, row) => sum + row.total, 0);
    const playDays = summaryRows.reduce((sum, row) => sum + row.days, 0);
    // 月別グラフの開閉状態（未保存時は非表示）
    const storageKey = MONTHLY_STORAGE_PREFIX + sectionKey;
    const visible = readStorage(storageKey) === '1';

    const subParts = [t('heatmap.range', { months: HEATMAP_CONFIG.SUMMARY_MONTHS })];
    if (showPlayDays) {
        subParts.push(t('heatmap.play_days', { days: formatNumber(playDays) }));
    }

    header.className = 'heatmap-head';
    header.innerHTML = `
        <h2 class="heatmap-head-label">${t(labelKey)}</h2>
        <span class="heatmap-head-total">${formatNumber(total)} ${t(unitKey)}</span>
        <span class="heatmap-head-sub">${subParts.join(' · ')}</span>
        <button type="button" class="btn heatmap-monthly-toggle" aria-expanded="${visible}" aria-controls="${elementId}-monthly">${t(visible ? 'heatmap.hide_monthly' : 'heatmap.show_monthly')}</button>
    `;

    const layout = readColumnLayout(elementId);
    const columns = layout ? `repeat(${layout.count}, ${layout.width}px)` : `repeat(${rows.length}, 1fr)`;
    const gridStyle = `grid-template-columns:${columns};gap:0 ${HEATMAP_CONFIG.DOMAIN_GUTTER}px`;
    const maxTotal = Math.max(...rows.map((row) => row.total), 0);
    const bars = rows.map((row) => {
        const height = maxTotal > 0 ? Math.round((row.total / maxTotal) * 72) : 0;
        return `<div class="heatmap-bar"><b>${formatNumber(row.total)}</b><i style="height:${height}%;background:${colors[1]}"></i></div>`;
    }).join('');
    const days = showPlayDays
        ? `<div class="heatmap-days" style="${gridStyle}">${rows.map((row) => `<span>${row.days > 0 ? row.days + t('heatmap.day_suffix') : ''}</span>`).join('')}</div>`
        : '';

    panel.innerHTML = `<div class="heatmap-bars" style="${gridStyle}">${bars}</div>${days}`;
    panel.hidden = !visible;

    const toggle = header.querySelector('.heatmap-monthly-toggle');
    toggle.addEventListener('click', () => {
        const nextVisible = panel.hidden;
        panel.hidden = !nextVisible;
        toggle.setAttribute('aria-expanded', String(nextVisible));
        toggle.textContent = t(nextVisible ? 'heatmap.hide_monthly' : 'heatmap.show_monthly');
        writeStorage(storageKey, nextVisible ? '1' : '0');
    });
}

// Cal-Heatmap表示関数
async function displayCalHeatmap(config) {
    const { data, elementId, limit, colors, unitKey } = config;
    try {
        // 二重に描画されないよう、前回の描画（ツールチップの要素を含む）を消してから描く。
        // 前回が途中で失敗した場合はインスタンスが無いので、中身も空にする
        await calendars.get(elementId)?.destroy();
        calendars.delete(elementId);
        document.getElementById(elementId).innerHTML = '';

        const cal = new CalHeatmap();
        const startDate = new Date();
        startDate.setFullYear(startDate.getFullYear() - 1);

        const plugins = [
            [
                window.Tooltip,
                {
                    enabled: true,
                    text: function (timestamp, value, dayjsDate) {
                        return `${dayjsDate.format('YYYY/MM/DD')}: ${formatNumber(value ?? 0)} ${t(unitKey)}`;
                    },
                },
            ],
        ];

        await cal.paint({
            itemSelector: `#${elementId}`,
            // 処理中の画面の裏で描くため、アニメーションの終了を待つ時間が無駄になる
            animationDuration: 0,
            range: HEATMAP_CONFIG.RANGE_MONTHS,
            domain:{
                type: 'month',
                gutter: HEATMAP_CONFIG.DOMAIN_GUTTER,
                padding: [0, 0, 0, 0],
                dynamicDimension: false,
                sort: 'asc',
                label: {text: 'YYYY/MM'}
            },
            subDomain: { type: 'day', label: null },
            date: {
                start: startDate,
                end: new Date(),
                highlight: [new Date()]
            },
            data: {
                // 0 の日は「記録なし」と同じ無彩色にする
                source: data.filter((datum) => Number(datum.value) !== 0),
                x: "date",
                y: (datum) => +datum['value']
            },
            scale: {
                color: {
                    type: 'linear',
                    range: colors,
                    domain: [0, limit],
                    clamp: true,
                },
            }
        }, plugins);

        calendars.set(elementId, cal);
        heatmapSections.set(config.sectionKey, config);
        renderSummary(config);
    } catch (error) {
        console.error("ヒートマップ生成エラー:", error);
        throw error;
    }
}

// 言語切り替え後に見出しと月別グラフを描き直す
document.addEventListener('translations-applied', () => {
    heatmapSections.forEach((config) => renderSummary(config));
});

/**
 * 打鍵数・更新数のヒートマップを描画する（score_change_to_json.js の processLoadedData から呼ばれる）。
 * DBの読み込みや描画に失敗した場合は例外を投げ、エラー表示は呼び出し元に任せる。
 */
export async function renderHeatmaps() {
    const heatmapData = await generateHeatmapData(scoreDbData, scorelogDbData);

    await displayCalHeatmap({
        sectionKey: 'notes',
        elementId: 'cal-heatmap-notes',
        data: heatmapData.notes,
        labelKey: 'heatmap.notes',
        unitKey: 'heatmap.unit_notes',
        limit: HEATMAP_CONFIG.NOTES_LIMIT,
        colors: HEATMAP_CONFIG.NOTES_COLORS,
        showPlayDays: true
    });
    await displayCalHeatmap({
        sectionKey: 'progress',
        elementId: 'cal-heatmap-progress',
        data: heatmapData.progress,
        labelKey: 'heatmap.progress',
        unitKey: 'heatmap.unit_updates',
        limit: HEATMAP_CONFIG.PROGRESS_LIMIT,
        colors: HEATMAP_CONFIG.PROGRESS_COLORS,
        showPlayDays: false
    });
}
