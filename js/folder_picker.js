import { loadDbFromArrayBuffer, loadBmzFromArrayBuffers } from './db_uploader.js';
import { t } from './i18n.js';
import { processLoadedData } from './score_change_to_json.js';
import { showScreen, showLoading } from './process_ui.js';
import { saveDirectoryHandle, loadDirectoryHandle, clearDirectoryHandle } from './utils/handle_store.js';
import { readStorage, writeStorage } from './utils/storage.js';

/**
 * File System Access API (showDirectoryPicker) を使って beatoraja ルートフォルダを選択させ、
 * config_sys.json を起点に score.db / scorelog.db / songdata.db を自動特定して読み込む。
 * BMZ Player のデータフォルダ（library.db と profiles/）か、その親のフォルダ（data/ を含む）を選んだ場合は、
 * library.db と profiles/<id>/score.db（それぞれ -wal があれば一緒に）を読み込み、beatoraja 形式に変換する。
 * 読み込めたら、続けて集計して結果画面まで進む（フォルダを選んだ時点で利用者の意思表示は済んでいるため）。
 * 非対応ブラウザ（Chromium 系以外）ではセクションを非表示にし、手動アップロードへフォールバックする。
 * 一度読み込んだフォルダのハンドルは IndexedDB に記憶し、次回は権限確認だけで再読み込みできる。
 */

let statusEl;
let selectWrap;
let profileSelect;
let restoreBtn;
let pickBtn;

// 前回読み込んだプレイヤー名の記憶用キー
const LAST_PLAYER_STORAGE_KEY = 'folder_picker.last_player';

// processDirectory 実行中のルートハンドル（読み込み成功時に永続化する対象）
let currentRootHandle = null;

document.addEventListener('DOMContentLoaded', () => {
    const section = document.getElementById('folder-picker-section');
    pickBtn = document.getElementById('folder-picker-btn');
    const manualDetails = document.getElementById('manual-upload');
    statusEl = document.getElementById('folder-picker-status');
    selectWrap = document.getElementById('folder-player-select-wrap');
    profileSelect = document.getElementById('folder-player-select');
    restoreBtn = document.getElementById('folder-restore-btn');

    if (!section || !pickBtn) return;

    // 機能検出: 非対応なら手動選択を主 UI として開いておき、フォルダ選択セクションは隠したままにする
    if (typeof window.showDirectoryPicker !== 'function') {
        if (manualDetails) manualDetails.open = true;
        document.getElementById('processData').classList.add('btn-primary');
        return;
    }

    section.hidden = false;
    pickBtn.addEventListener('click', handlePick);
    if (profileSelect) profileSelect.addEventListener('change', handleProfileChange);
    if (restoreBtn) restoreBtn.addEventListener('click', handleRestore);

    // 記憶済みのフォルダがあれば「前回のフォルダから読み込む」ボタンを表示する
    initRestoreButton();
});

// 記憶済みハンドルを読み込み、あれば復元ボタンを表示する
async function initRestoreButton() {
    if (!restoreBtn) return;
    const handle = await loadDirectoryHandle();
    if (!handle) return;
    showRestoreButton(handle.name);
}

// 前回のフォルダがあれば、それを読み込むのが主な操作になる（目立たせるボタンは1つだけにする）
function showRestoreButton(folderName) {
    if (!restoreBtn) return;
    restoreBtn.textContent = t('folder.restore_button', { name: folderName });
    restoreBtn.hidden = false;
    pickBtn.classList.remove('btn-primary');
}

function hideRestoreButton() {
    if (restoreBtn) restoreBtn.hidden = true;
    pickBtn.classList.add('btn-primary');
}

// 復元ボタン: 権限を確認（必要なら要求）してから記憶済みフォルダを再処理する
async function handleRestore() {
    resetStatus();
    if (selectWrap) selectWrap.hidden = true;

    // ハンドルが消えていた・権限が得られなかった場合は通常のフォルダ選択へ誘導
    const handle = await loadDirectoryHandle();
    if (!handle || !(await ensureReadPermission(handle))) {
        await failRestore();
        return;
    }

    await processDirectory(handle, { fromRestore: true });
}

// 読み取り権限を確認し、未許可なら要求する。
// queryPermission が無い実装（古い環境・モック）は許可済み扱い、requestPermission が無ければ要求できないので不許可。
async function ensureReadPermission(handle) {
    try {
        if (typeof handle.queryPermission !== 'function') return true;
        if (await handle.queryPermission({ mode: 'read' }) === 'granted') return true;
        if (typeof handle.requestPermission !== 'function') return false;
        return await handle.requestPermission({ mode: 'read' }) === 'granted';
    } catch (e) {
        return false;
    }
}

// 記憶したフォルダが使えない場合: 記憶を破棄して復元ボタンを隠し、選び直しへ誘導する
async function failRestore() {
    await clearDirectoryHandle();
    hideRestoreButton();
    showError(t('folder.error_restore'));
}

// プレイヤー（プロファイル）切り替え時に参照する状態。pendingLoad は候補1つを読み込む関数
let pendingCandidates = null;
let pendingLoad = null;

async function handlePick() {
    let dirHandle;
    try {
        dirHandle = await window.showDirectoryPicker({ mode: 'read' });
    } catch (e) {
        // ユーザーがダイアログをキャンセルした場合は静かに無視
        if (e && e.name === 'AbortError') return;
        showError(t('folder.error_generic'));
        return;
    }
    resetStatus();
    if (selectWrap) selectWrap.hidden = true;

    await processDirectory(dirHandle);
}

async function processDirectory(rootHandle, options = {}) {
    const fromRestore = options.fromRestore === true;
    // 読み込み成功時に永続化する対象として保持
    currentRootHandle = rootHandle;

    // 1. config_sys.json の存在で beatoraja ルートを判定。無ければ BMZ Player のデータフォルダかを調べる
    let config;
    try {
        const fh = await rootHandle.getFileHandle('config_sys.json');
        const file = await fh.getFile();
        config = JSON.parse(await file.text());
    } catch (e) {
        const bmzDataDir = await findBmzDataDir(rootHandle);
        if (bmzDataDir) {
            await processBmzDirectory(bmzDataDir);
        } else if (fromRestore) {
            // 記憶したフォルダが移動・削除された場合
            await failRestore();
        } else {
            showError(t('folder.error_not_beatoraja'));
        }
        return;
    }

    const songpath = config.songpath || 'songdata.db';
    const playerpath = config.playerpath || 'player';

    // 2. songdata.db を解決
    const songdataHandle = await resolveHandle(rootHandle, songpath, 'songdata.db', 'file');
    if (!songdataHandle) {
        showError(t('folder.error_no_songdata'));
        return;
    }

    // 3. player ディレクトリを解決
    const playerDir = await resolveHandle(rootHandle, playerpath, 'player', 'directory');
    if (!playerDir) {
        showError(t('folder.error_no_player'));
        return;
    }

    // 4. score.db を持つプロファイルディレクトリを列挙
    const candidates = [];
    for await (const entry of playerDir.values()) {
        if (entry.kind !== 'directory') continue;
        try {
            await entry.getFileHandle('score.db');
            candidates.push(entry);
        } catch (e) {
            // score.db が無いディレクトリは候補から除外
        }
    }

    if (candidates.length === 0) {
        showError(t('folder.error_no_profiles'));
        return;
    }

    // 5. プレイヤーセレクトを表示し、自動選択したプレイヤーを即読み込む
    await setupProfileSelect(candidates, (profile) => loadProfile(profile, songdataHandle), config.playername);
}

/* ============================================
   BMZ Player
   ============================================ */

// 子ディレクトリ・ファイルのハンドル。無ければ null
async function childDirectory(dir, name) {
    try { return await dir.getDirectoryHandle(name); } catch (e) { return null; }
}
async function childFile(dir, name) {
    try { return await dir.getFileHandle(name); } catch (e) { return null; }
}

// BMZ のデータフォルダ（library.db と profiles/ を持つ）を返す。ポータブル版のフォルダなら data/ を見る
async function findBmzDataDir(rootHandle) {
    for (const dir of [rootHandle, await childDirectory(rootHandle, 'data')]) {
        if (dir && await childFile(dir, 'library.db') && await childDirectory(dir, 'profiles')) return dir;
    }
    return null;
}

async function processBmzDirectory(dataDir) {
    const libraryHandle = await childFile(dataDir, 'library.db');
    const profilesDir = await childDirectory(dataDir, 'profiles');
    const candidates = [];
    for await (const entry of profilesDir.values()) {
        if (entry.kind === 'directory' && await childFile(entry, 'score.db')) candidates.push(entry);
    }
    if (candidates.length === 0) {
        showError(t('bmz.error_no_profiles'));
        return;
    }
    // BMZ の既定のプロファイル名は default
    await setupProfileSelect(candidates, (profile) => loadBmzProfile(profile, dataDir, libraryHandle), 'default');
}

// ファイルの中身。-wal のように無いことがあるものは null
async function readOptional(dir, name) {
    const handle = await childFile(dir, name);
    return handle ? (await handle.getFile()).arrayBuffer() : null;
}

async function loadBmzProfile(profileHandle, dataDir, libraryHandle) {
    await showLoading(t('folder.loading'), 5);
    try {
        await loadBmzFromArrayBuffers({
            library: await (await libraryHandle.getFile()).arrayBuffer(),
            libraryWal: await readOptional(dataDir, 'library.db-wal'),
            score: await (await (await profileHandle.getFileHandle('score.db')).getFile()).arrayBuffer(),
            scoreWal: await readOptional(profileHandle, 'score.db-wal'),
        });
    } catch (e) {
        failLoad(t('folder.error_load') + (e && e.message ? e.message : e));
        return;
    }
    await finishProfileLoad(profileHandle);
}

// 自動選択の優先順: 前回読み込んだプレイヤー（localStorage） → 既定のプレイヤー（beatoraja は config_sys.json の playername） → 先頭
function pickAutoProfileIndex(candidates, defaultName) {
    const remembered = readStorage(LAST_PLAYER_STORAGE_KEY);
    if (remembered) {
        const i = candidates.findIndex(c => c.name === remembered);
        if (i >= 0) return i;
    }
    if (defaultName) {
        const i = candidates.findIndex(c => c.name === defaultName);
        if (i >= 0) return i;
    }
    return 0;
}

async function setupProfileSelect(candidates, load, defaultName) {
    const autoIndex = pickAutoProfileIndex(candidates, defaultName);

    if (!selectWrap || !profileSelect) {
        // select UI が無い環境では自動選択のみ（安全側フォールバック）
        await load(candidates[autoIndex]);
        return;
    }
    pendingCandidates = candidates;
    pendingLoad = load;

    profileSelect.innerHTML = '';
    candidates.forEach((c, i) => {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = c.name;
        profileSelect.appendChild(opt);
    });
    profileSelect.value = String(autoIndex);
    // 候補が1つでも「どのプレイヤーを読み込んだか」が分かるよう常に表示する
    profileSelect.disabled = candidates.length === 1;
    selectWrap.hidden = false;

    await load(candidates[autoIndex]);
}

// セレクト変更で即座に選択プレイヤーを再読み込みする
async function handleProfileChange() {
    if (!pendingCandidates || !profileSelect) return;
    const idx = parseInt(profileSelect.value, 10);
    const profile = pendingCandidates[idx];
    if (!profile || !pendingLoad) return;
    await pendingLoad(profile);
}

async function loadProfile(profileHandle, songdataHandle) {
    await showLoading(t('folder.loading'), 5);

    // score.db は候補判定時に存在確認済み。scorelog.db は個別に確認する。
    let scoreHandle;
    let scorelogHandle;
    try {
        scoreHandle = await profileHandle.getFileHandle('score.db');
    } catch (e) {
        failLoad(t('folder.error_no_profiles'));
        return;
    }
    try {
        scorelogHandle = await profileHandle.getFileHandle('scorelog.db');
    } catch (e) {
        failLoad(t('folder.error_no_scorelog'));
        return;
    }

    try {
        const scoreBuf = await (await scoreHandle.getFile()).arrayBuffer();
        const scorelogBuf = await (await scorelogHandle.getFile()).arrayBuffer();
        const songdataBuf = await (await songdataHandle.getFile()).arrayBuffer();

        await loadDbFromArrayBuffer('score.db', scoreBuf);
        await loadDbFromArrayBuffer('scorelog.db', scorelogBuf);
        await loadDbFromArrayBuffer('songdata.db', songdataBuf);
    } catch (e) {
        failLoad(t('folder.error_load') + (e && e.message ? e.message : e));
        return;
    }
    await finishProfileLoad(profileHandle);
}

// 読み込み成功後の共通処理（beatoraja / BMZ）。続けて集計し、結果画面まで進む
async function finishProfileLoad(profileHandle) {
    // 次回フォルダ選択時の自動選択用に、最後に読み込んだプレイヤーを記憶する
    writeStorage(LAST_PLAYER_STORAGE_KEY, profileHandle.name);

    // 読み込み完全成功時に、次回再利用のためルートフォルダのハンドルを永続化する。
    // 保存失敗（モックハンドル・非対応環境等）は握りつぶし、本体フローには影響させない。
    if (currentRootHandle) {
        const saved = await saveDirectoryHandle(currentRootHandle);
        if (saved) showRestoreButton(currentRootHandle.name);
    }

    showStatus(t('folder.success', { player: profileHandle.name }), 'success');
    await processLoadedData();
}

// 読み込みに失敗したら読み込み画面に戻す。プレイヤー欄は残るので、別のプレイヤーを選び直せる
function failLoad(message) {
    showScreen('upload');
    const hasOtherPlayers = pendingCandidates !== null && pendingCandidates.length > 1;
    showStatus(message + t(hasOtherPlayers ? 'folder.other_player_hint' : 'folder.fallback_hint'), 'error');
}

/* ============================================
   パス解決ヘルパ
   ============================================ */

// 絶対パス判定: "/" 始まり、または "X:" 形式（Windows ドライブ）
function isAbsolutePath(p) {
    return /^([A-Za-z]:|\/)/.test(p);
}

// パスを "/" 区切りに正規化し、"." や空セグメントを除いた配列を返す
function splitPath(rawPath) {
    return rawPath
        .replace(/\\/g, '/')
        .split('/')
        .filter(seg => seg && seg !== '.');
}

// rawPath をルートからの相対パスとして辿り、ファイル/ディレクトリのハンドルを返す。
// 絶対パスや存在しないパスは解決不能として null を返す。kind: 'file' | 'directory'
async function tryResolve(root, rawPath, kind) {
    if (isAbsolutePath(rawPath.replace(/\\/g, '/'))) return null;
    const segments = splitPath(rawPath);
    let fileName = null;
    if (kind === 'file') {
        if (segments.length === 0) return null;
        fileName = segments.pop();
    }
    try {
        let dir = root;
        for (const seg of segments) {
            dir = await dir.getDirectoryHandle(seg);
        }
        return kind === 'file' ? await dir.getFileHandle(fileName) : dir;
    } catch (e) {
        return null;
    }
}

// rawPath で解決を試み、失敗したら既定名でルート直下を再試行する
async function resolveHandle(root, rawPath, defaultName, kind) {
    const handle = await tryResolve(root, rawPath, kind);
    if (handle || rawPath === defaultName) return handle;
    return tryResolve(root, defaultName, kind);
}

/* ============================================
   ステータス表示
   ============================================ */

function resetStatus() {
    showStatus('', 'info');
}

// kind: 'info' | 'success' | 'error'
function showStatus(message, kind) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.remove('message-error', 'message-success');
    if (kind !== 'info') {
        statusEl.classList.add(`message-${kind}`);
    }
}

// エラー表示。手動選択へのフォールバック誘導を末尾に付ける。
function showError(message) {
    showStatus(message + t('folder.fallback_hint'), 'error');
}
