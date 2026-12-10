// --- ヒートマップ（Cal-Heatmap）と月別サマリの描画 ---
import { scoreDbData, scorelogDbData } from './db_uploader.js';
import { t } from './i18n.js';
import { HEATMAP_CONFIG } from './constants.js';
import { generateHeatmapData, summarizeMonths } from './heatmap_data.js';
import { showProcessError } from './process_ui.js';
import { readStorage, writeStorage } from './utils/storage.js';

// 描画済みヒートマップの設定。言語切り替え時の再描画に使う
const heatmapSections = new Map();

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
    const { sectionKey, elementId, labelKey, unitKey, data, showPlayDays } = config;
    const header = document.getElementById(`${elementId}-pre`);
    const panel = document.getElementById(`${elementId}-monthly`);
    if (!header || !panel) {
        return;
    }

    const rows = summarizeMonths(data);
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    const playDays = rows.reduce((sum, row) => sum + row.days, 0);
    // 月別グラフの開閉状態（未保存時は非表示）
    const storageKey = MONTHLY_STORAGE_PREFIX + sectionKey;
    const visible = readStorage(storageKey) === '1';

    const subParts = [t('heatmap.range', { months: HEATMAP_CONFIG.RANGE_MONTHS })];
    if (showPlayDays) {
        subParts.push(t('heatmap.play_days', { days: playDays }));
    }

    header.className = 'heatmap-head';
    header.innerHTML = `
        <span class="heatmap-head-label">${t(labelKey)}</span>
        <span class="heatmap-head-total">${total.toLocaleString('en-US')}<span class="heatmap-head-unit">${t(unitKey)}</span></span>
        <span class="heatmap-head-sub">${subParts.join(' · ')}</span>
        <button type="button" class="heatmap-monthly-toggle" aria-expanded="${visible}" aria-controls="${elementId}-monthly">${t(visible ? 'heatmap.hide_monthly' : 'heatmap.show_monthly')}</button>
    `;

    const layout = readColumnLayout(elementId);
    const columns = layout ? `repeat(${layout.count}, ${layout.width}px)` : `repeat(${rows.length}, 1fr)`;
    const gridStyle = `grid-template-columns:${columns};gap:0 ${HEATMAP_CONFIG.DOMAIN_GUTTER}px`;
    const maxTotal = Math.max(...rows.map((row) => row.total), 0);
    const bars = rows.map((row) => {
        const height = maxTotal > 0 ? Math.round((row.total / maxTotal) * 72) : 0;
        return `<div class="heatmap-bar"><b>${row.total.toLocaleString('en-US')}</b><i style="height:${height}%"></i></div>`;
    }).join('');
    const days = showPlayDays
        ? `<div class="heatmap-days" style="${gridStyle}">${rows.map((row) => `<span>${row.days > 0 ? row.days + t('heatmap.day_suffix') : ''}</span>`).join('')}</div>`
        : '';

    panel.className = `heatmap-monthly heatmap-monthly-${sectionKey}`;
    panel.innerHTML = `<div class="heatmap-chart"><div class="heatmap-bars" style="${gridStyle}">${bars}</div></div>${days}`;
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
    const { data, elementId, limit, colorScheme, tooltipUnit } = config;
    try {
        const cal = new CalHeatmap();
        const startDate = new Date();
        startDate.setFullYear(startDate.getFullYear() - 1);

        const plugins = [
            [
                window.Tooltip,
                {
                    enabled: true,
                    text: function (timestamp, value, dayjsDate) {
                        const displayValue = value !== null ? value.toLocaleString() : 0;
                        return `${dayjsDate.format('YYYY/MM/DD')}: ${displayValue} ${tooltipUnit}`;
                    },
                },
            ],
        ];

        await cal.paint({
            itemSelector: `#${elementId}`,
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
                source: data,
                x: "date",
                y: (datum) => +datum['value']
            },
            scale: {
                color: {
                    scheme: colorScheme,
                    type: 'linear',
                    domain: [0, limit],
                },
            }
        }, plugins);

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

// 「データ処理開始」でヒートマップを描画する
document.getElementById("processData").addEventListener("click", async () => {
    if (!scoreDbData || !scorelogDbData) {
        alert(t('heatmap.missing_db'));
        return;
    }

    try {
        const heatmapData = await generateHeatmapData(scoreDbData, scorelogDbData);

        await displayCalHeatmap({
            sectionKey: 'notes',
            elementId: 'cal-heatmap-notes',
            data: heatmapData.notes,
            labelKey: 'heatmap.notes',
            unitKey: 'heatmap.unit_notes',
            limit: HEATMAP_CONFIG.NOTES_LIMIT,
            colorScheme: HEATMAP_CONFIG.NOTES_COLOR_SCHEME,
            tooltipUnit: 'Notes',
            showPlayDays: true
        });
        await displayCalHeatmap({
            sectionKey: 'progress',
            elementId: 'cal-heatmap-progress',
            data: heatmapData.progress,
            labelKey: 'heatmap.progress',
            unitKey: 'heatmap.unit_updates',
            limit: HEATMAP_CONFIG.PROGRESS_LIMIT,
            colorScheme: HEATMAP_CONFIG.PROGRESS_COLOR_SCHEME,
            tooltipUnit: t('heatmap.updates'),
            showPlayDays: false
        });
    } catch (error) {
        console.error("ヒートマップ処理エラー:", error);
        showProcessError(error);
    }
});
