import assert from "node:assert/strict";
import { mkdtemp, open, rm, writeFile } from "node:fs/promises";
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

test("finds a requested large row across index chunks", async t => {
  const path = await samplePath(t);
  const payload = "x".repeat(1024 * 1024);
  const handle = await open(path, "w");
  try {
    for (let line = 1; line <= 51; line++) {
      await handle.write(JSON.stringify({ line, payload }) + "\n");
    }
  } finally {
    await handle.close();
  }
  const file = await IndexedLineFile.open(path);
  assert.equal(file.lineCount, 51);
  const value = JSON.parse(await file.readLine(37)) as { line: number; payload: string };
  assert.equal(value.line, 37);
  assert.equal(value.payload, payload);
});
