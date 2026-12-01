export const PDF_CHUNK = 262144;
export const PDF_WARM_LIMIT = 24 * 1024 * 1024;

/** Cloud PDF data belongs to the open reader, never to a browser cache or vault. */
export class PdfSessionBytes {
  private readonly chunks = new Map<number, Promise<Uint8Array>>();
  private readonly controller = new AbortController();
  readonly signal = this.controller.signal;

  constructor(readonly size: number, private readonly fetchRange: (begin: number, end: number, signal: AbortSignal) => Promise<Uint8Array>) {}

  private chunk(begin: number) {
    this.signal.throwIfAborted();
    const found = this.chunks.get(begin);
    if (found) return found;
    const end = Math.min(this.size, begin + PDF_CHUNK);
    const request = this.fetchRange(begin, end, this.signal).then(bytes => {
      this.signal.throwIfAborted();
      if (bytes.length !== end - begin) throw new Error('الجزء المستلم من PDF غير مكتمل');
      return bytes;
    }).catch(error => { this.chunks.delete(begin); throw error; });
    this.chunks.set(begin, request);
    if (this.size > PDF_WARM_LIMIT && this.chunks.size > 32) this.chunks.delete(this.chunks.keys().next().value!);
    return request;
  }

  async read(begin: number, end: number) {
    if (!Number.isInteger(begin) || !Number.isInteger(end) || begin < 0 || end <= begin || end > this.size) throw new Error('نطاق PDF غير صالح');
    const result = new Uint8Array(end - begin);
    for (let offset = Math.floor(begin / PDF_CHUNK) * PDF_CHUNK; offset < end; offset += PDF_CHUNK) {
      const bytes = await this.chunk(offset);
      const from = Math.max(begin, offset);
      const to = Math.min(end, offset + bytes.length);
      result.set(bytes.subarray(from - offset, to - offset), from - begin);
    }
    return result;
  }

  async warm() {
    if (this.size > PDF_WARM_LIMIT) return false;
    // Fetch consecutive ranges with bounded concurrency while the current page is readable.
    for (let offset = 0; offset < this.size; offset += 3 * PDF_CHUNK) {
      await Promise.all([offset, offset + PDF_CHUNK, offset + 2 * PDF_CHUNK]
        .filter(begin => begin < this.size).map(begin => this.chunk(begin)));
    }
    return true;
  }

  close() { this.controller.abort(); this.chunks.clear(); }
}

export function pageTurnProgress(distance: number, width: number) {
  return Math.max(0, Math.min(1, Math.abs(distance) / Math.max(1, width * 0.9)));
}

export function completePageTurn(distance: number, width: number, elapsed: number) {
  return pageTurnProgress(distance, width) >= 0.34 || (Math.abs(distance) >= 42 && elapsed <= 220);
}
