import { createReadStream, promises as fs } from "node:fs";

export interface IndexProgress {
  bytesRead: number;
  totalBytes: number;
}

/** A byte-offset line index. File contents are never retained in memory. */
export class IndexedLineFile {
  private constructor(
    private readonly path: string,
    readonly size: number,
    private readonly starts: number[],
  ) {}

  static async open(
    path: string,
    onProgress?: (progress: IndexProgress) => void,
  ): Promise<IndexedLineFile> {
    const stat = await fs.stat(path);
    if (!stat.isFile()) {
      throw new Error("The selected path is not a regular file.");
    }
    if (!Number.isSafeInteger(stat.size)) {
      throw new Error("The file is too large for safe byte offsets in Node.js.");
    }

    const starts = [0];
    let offset = 0;
    let lastProgress = 0;
    const stream = createReadStream(path, { highWaterMark: 4 * 1024 * 1024 });

    for await (const chunk of stream) {
      const bytes = chunk as Buffer;
      let newline = bytes.indexOf(0x0a);
      while (newline !== -1) {
        starts.push(offset + newline + 1);
        newline = bytes.indexOf(0x0a, newline + 1);
      }
      offset += bytes.length;
      if (onProgress && offset - lastProgress >= 16 * 1024 * 1024) {
        lastProgress = offset;
        onProgress({ bytesRead: offset, totalBytes: Math.max(stat.size, offset) });
      }
    }

    // EOF is not a line start, even for an empty file.
    if (starts.at(-1) === offset) starts.pop();
    onProgress?.({ bytesRead: offset, totalBytes: offset });
    return new IndexedLineFile(path, offset, starts);
  }

  get lineCount(): number {
    return this.starts.length;
  }

  async readLine(lineNumber: number): Promise<string> {
    if (!Number.isInteger(lineNumber) || lineNumber < 1 || lineNumber > this.lineCount) {
      throw new RangeError(`Line must be between 1 and ${this.lineCount}.`);
    }
    const index = lineNumber - 1;
    const start = this.starts[index];
    const end = index + 1 < this.starts.length ? this.starts[index + 1] : this.size;
    const length = end - start;
    const handle = await fs.open(this.path, "r");
    try {
      const buffer = Buffer.allocUnsafe(length);
      let read = 0;
      while (read < length) {
        const result = await handle.read(buffer, read, length - read, start + read);
        if (result.bytesRead === 0) break;
        read += result.bytesRead;
      }
      if (read > 0 && buffer[read - 1] === 0x0a) {
        read--;
        if (read > 0 && buffer[read - 1] === 0x0d) read--;
      }
      return buffer.subarray(0, read).toString("utf8");
    } finally {
      await handle.close();
    }
  }
}
