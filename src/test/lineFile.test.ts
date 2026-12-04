import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { IndexedLineFile } from "../lineFile";

async function samplePath(t: TestContext): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "jsonl-viewer-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "sample.jsonl");
}

test("indexes physical lines with LF, CRLF, empty, and unterminated records", async t => {
  const path = await samplePath(t);
  for (const [raw, expected] of [
    ["", []],
    ["\n", [""]],
    ['{"a":1}\r\n{"b":2}\n', ['{"a":1}', '{"b":2}']],
    ['{"name":"中文"}\n{"name":"日本語"}', ['{"name":"中文"}', '{"name":"日本語"}']],
    ['{"x":1}\r', ['{"x":1}\r']],
  ] as const) {
    await writeFile(path, raw);
    const file = await IndexedLineFile.open(path);
    assert.equal(file.lineCount, expected.length);
    assert.deepEqual(await Promise.all(expected.map((_, index) => file.readLine(index + 1))), expected);
    await assert.rejects(file.readLine(expected.length + 1), RangeError);
  }
});

test("reads a row that spans index chunks and preserves its UTF-8 text", async t => {
  const path = await samplePath(t);
  const precedingRow = "null\n";
  const startOfRow = '{"text":"';
  // Put the first byte of a multibyte character at the end of the 4 MiB scan chunk.
  const padding = "x".repeat(4 * 1024 * 1024 - Buffer.byteLength(precedingRow + startOfRow) - 1);
  const row = startOfRow + padding + '中文"}';
  await writeFile(path, precedingRow + row + "\n42");

  const file = await IndexedLineFile.open(path);
  assert.equal(file.lineCount, 3);
  assert.equal(await file.readLine(3), "42");
  assert.equal(await file.readLine(2), row);
});
