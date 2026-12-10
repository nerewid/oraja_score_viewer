// ページネーション機能
import { logger } from './utils/logger.js';
import { t } from './i18n.js';

export function initializePagination() {
    let currentPage = 1;
    let itemsPerPage = 100;
    const allItems = document.querySelectorAll('[data-page-item]');
    const totalItems = allItems.length;

    logger.debug('Pagination initialized:', totalItems, 'items');

    function updatePagination() {
        const totalPages = Math.ceil(totalItems / itemsPerPage);
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;

        logger.debug(`Showing items ${startIndex + 1}-${Math.min(endIndex, totalItems)} of ${totalItems}`);

        // アイテムの表示/非表示
        allItems.forEach((item, index) => {
            item.style.display = (index >= startIndex && index < endIndex) ? '' : 'none';
        });

        // ページ情報更新
        const pageInfo = t('pagination.info', { start: startIndex + 1, end: Math.min(endIndex, totalItems), total: totalItems });
        const pageInfoElement = document.getElementById('results-page-info');
        if (pageInfoElement) {
            pageInfoElement.textContent = pageInfo;
        }

        // ページ番号ボタン生成
        updatePageNumbers(totalPages);

        // ボタンの有効/無効
        const disableFirst = currentPage === 1;
        const disableLast = currentPage === totalPages || totalPages === 0;
        const disabledByButton = { first: disableFirst, prev: disableFirst, next: disableLast, last: disableLast };
        for (const [name, disabled] of Object.entries(disabledByButton)) {
            const button = document.getElementById(`results-${name}-page`);
            if (button) button.disabled = disabled;
        }

        // スクロールを上部に
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function updatePageNumbers(totalPages) {
        const maxButtons = 5;
        let startPage = Math.max(1, currentPage - Math.floor(maxButtons / 2));
        let endPage = Math.min(totalPages, startPage + maxButtons - 1);

        if (endPage - startPage < maxButtons - 1) {
            startPage = Math.max(1, endPage - maxButtons + 1);
        }

        const container = document.getElementById('results-page-numbers');
        if (!container) return;

        container.innerHTML = '';
        for (let i = startPage; i <= endPage; i++) {
            const btn = document.createElement('button');
            btn.textContent = i;
            btn.className = i === currentPage ? 'active' : '';
            btn.addEventListener('click', () => {
                currentPage = i;
                updatePagination();
            });
            container.appendChild(btn);
        }
    }

    // イベントリスナー: 各ボタンの移動先ページを返す関数（移動しない場合は null）
    const getTotalPages = () => Math.ceil(totalItems / itemsPerPage);
    const navigation = {
        first: () => 1,
        prev: () => (currentPage > 1 ? currentPage - 1 : null),
        next: () => (currentPage < getTotalPages() ? currentPage + 1 : null),
        last: () => getTotalPages(),
    };
    for (const [name, getTargetPage] of Object.entries(navigation)) {
        const button = document.getElementById(`results-${name}-page`);
        if (!button) continue;
        button.addEventListener('click', () => {
            const targetPage = getTargetPage();
            if (targetPage === null) return;
            currentPage = targetPage;
            updatePagination();
        });
    }

    const itemsSelect = document.getElementById('results-items-per-page');
    if (itemsSelect) {
        itemsSelect.addEventListener('change', (e) => {
            itemsPerPage = parseInt(e.target.value);
            currentPage = 1;
            updatePagination();
        });
    }

    // 初期化
    if (totalItems > 0) {
        updatePagination();
    }
}
