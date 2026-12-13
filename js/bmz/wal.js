/**
 * SQLite の WAL ファイル（`*.db-wal`）の内容を DB 本体のバイト列に反映する。
 *
 * BMZ Player は直近の書き込みを WAL に置き、終了後も本体へ書き戻さないことがある。
 * sql.js は DB をメモリ上の 1 ファイルとして開くため WAL を読まず、そのままだと最近のプレイが抜ける。
 * ここでは SQLite のファイル形式（https://www.sqlite.org/fileformat2.html#walformat）に従い、
 * ヘッダの salt とチェックサムが一致するフレームのうち、最後にコミットされたところまでを反映する。
 */

const WAL_MAGIC_LE = 0x377f0682; // チェックサムを little-endian の 32bit 語で計算する
const WAL_MAGIC_BE = 0x377f0683; // 同 big-endian
const WAL_HEADER_SIZE = 32;
const FRAME_HEADER_SIZE = 24;

// SQLite の WAL チェックサム。data の [start, end) を 8 バイトずつ足し込む
function checksum(view, start, end, bigEndian, s0, s1) {
    for (let i = start; i < end; i += 8) {
        s0 = (s0 + view.getUint32(i, !bigEndian) + s1) >>> 0;
        s1 = (s1 + view.getUint32(i + 4, !bigEndian) + s0) >>> 0;
    }
    return [s0, s1];
}

/**
 * WAL を反映した DB のバイト列を返す。WAL が空・壊れている・別の DB のものなら、本体をそのまま返す。
 * @param {Uint8Array} dbBytes DB 本体
 * @param {Uint8Array|null|undefined} walBytes WAL ファイル
 * @returns {{bytes: Uint8Array, frames: number}} frames は反映したフレーム数
 */
export function applyWal(dbBytes, walBytes) {
    if (!walBytes || walBytes.length < WAL_HEADER_SIZE) return { bytes: dbBytes, frames: 0 };
    const wal = new DataView(walBytes.buffer, walBytes.byteOffset, walBytes.byteLength);
    const magic = wal.getUint32(0, false);
    if (magic !== WAL_MAGIC_LE && magic !== WAL_MAGIC_BE) return { bytes: dbBytes, frames: 0 };
    const bigEndian = magic === WAL_MAGIC_BE;
    const pageSize = wal.getUint32(8, false) === 1 ? 65536 : wal.getUint32(8, false);
    const salt1 = wal.getUint32(16, false);
    const salt2 = wal.getUint32(20, false);
    let [s0, s1] = checksum(wal, 0, 24, bigEndian, 0, 0);
    if (s0 !== wal.getUint32(24, false) || s1 !== wal.getUint32(28, false)) return { bytes: dbBytes, frames: 0 };

    // ページ番号 → そのページの最新内容の位置。コミットフレームに達した時点の内容だけを確定させる
    const pending = new Map();
    let committed = new Map();
    let committedPages = 0;
    const frameSize = FRAME_HEADER_SIZE + pageSize;
    for (let offset = WAL_HEADER_SIZE; offset + frameSize <= walBytes.length; offset += frameSize) {
        if (wal.getUint32(offset + 8, false) !== salt1 || wal.getUint32(offset + 12, false) !== salt2) break;
        [s0, s1] = checksum(wal, offset, offset + 8, bigEndian, s0, s1);
        [s0, s1] = checksum(wal, offset + FRAME_HEADER_SIZE, offset + frameSize, bigEndian, s0, s1);
        if (s0 !== wal.getUint32(offset + 16, false) || s1 !== wal.getUint32(offset + 20, false)) break;
        pending.set(wal.getUint32(offset, false), offset + FRAME_HEADER_SIZE);
        const commitSize = wal.getUint32(offset + 4, false);
        if (commitSize > 0) {
            committed = new Map([...committed, ...pending]);
            pending.clear();
            committedPages = commitSize;
        }
    }
    if (committed.size === 0) return { bytes: dbBytes, frames: 0 };

    const out = new Uint8Array(committedPages * pageSize);
    out.set(dbBytes.subarray(0, Math.min(dbBytes.length, out.length)));
    for (const [page, at] of committed) {
        if (page >= 1 && page <= committedPages) out.set(walBytes.subarray(at, at + pageSize), (page - 1) * pageSize);
    }
    // ロールバックジャーナル形式の DB として開かせる（sql.js は共有メモリを使う WAL モードを扱えない）。
    // ヘッダの DB サイズも反映後のページ数に合わせ、有効な値として扱われるよう変更カウンタと揃える
    const header = new DataView(out.buffer);
    out[18] = 1;
    out[19] = 1;
    header.setUint32(28, committedPages, false);
    header.setUint32(92, header.getUint32(24, false), false);
    return { bytes: out, frames: committed.size };
}
