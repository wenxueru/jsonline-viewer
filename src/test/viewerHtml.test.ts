import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { viewerHtml } from "../viewerHtml";

function viewer(t: TestContext, { fileName, folders, platform }: {
  fileName?: string; folders?: readonly string[]; platform?: string;
} = {}) {
  const sent: unknown[] = [];
  const dom = new JSDOM(viewerHtml(fileName, folders), {
    runScripts: "dangerously",
    beforeParse(window) {
      if (platform) Object.defineProperty(window.navigator, "platform", { value: platform });
      (window as unknown as { acquireVsCodeApi: () => unknown }).acquireVsCodeApi = () => ({
        postMessage: (message: unknown) => sent.push(structuredClone(message)),
      });
    },
  });
  t.after(() => dom.window.close());
  const { window } = dom;
  const { document } = window;
  const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const content = byId("content");
  const receive = (data: unknown) => window.dispatchEvent(new window.MessageEvent("message", { data }));
  const load = (raw: string, line = 1, lineCount = 2) => receive({
    type: "line", raw, line, lineCount, byteLength: Buffer.byteLength(raw), fileSize: 2048,
  });
  const click = (mode: string) => byId("tab-" + mode).click();
  const key = (element: HTMLElement, key: string) =>
    element.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  return { window, document, byId, content, receive, load, click, key, sent };
}

test("Pretty and Tree show readable JSON while Raw preserves the original source", t => {
  const view = viewer(t);
  const raw = String.raw`  { "n":9007199254740993, "n":1.00e+09, "<script>": "first\nsecond\tvalue\r\nthird <img src=x>", "literal":"literal\\n", "bool":false, "links":["https:\/\/example.org\/a%2Fb?q=a%26b\u0026x=1#L18","See http://example.org/wiki/A_(B) today.","See (https://example.org),(https://example.com).","command:test","file:///tmp/demo","javascript:void(0)"] }  `;
  view.load(raw);
  assert.equal(view.document.querySelector('[aria-selected="true"]')?.id, "tab-pretty");
  assert.match(view.content.textContent!, /first\nsecond\tvalue\r\nthird <img src=x>/);
  assert.ok(view.content.textContent?.includes(String.raw`"literal\\n"`));
  assert.equal(view.content.querySelector(".key")?.textContent, '"n":');

  for (const mode of ["pretty", "tree", "raw"]) {
    view.click(mode);
    assert.equal(view.content.querySelector("img, script"), null);
    const links = [...view.content.querySelectorAll<HTMLAnchorElement>("a[href]")];
    assert.deepEqual(links.map(link => link.href), [
      "https://example.org/a%2Fb?q=a%26b&x=1#L18",
      "http://example.org/wiki/A_(B)",
      "https://example.org/",
      "https://example.com/",
    ], mode);
  }
  assert.equal(view.content.textContent, raw);
  assert.deepEqual([...view.content.querySelectorAll(".number")].map(node => node.textContent), ["9007199254740993", "1.00e+09"]);
  assert.equal(view.content.querySelector("a")?.textContent, String.raw`https:\/\/example.org\/a%2Fb?q=a%26b\u0026x=1#L18`);
});

test("links open through VS Code on platform modifier-click or keyboard activation", t => {
  for (const platform of ["MacIntel", "Win32"]) {
    const view = viewer(t, { platform });
    const url = "https://bitbucket.org/CaioMGA/phaser-tetris";
    view.load(JSON.stringify(url));
    const link = view.content.querySelector<HTMLAnchorElement>("a[href]")!;
    const opened: string[] = [];
    // VS Code opens anchors through a bubbling window click listener.
    view.window.addEventListener("click", event => {
      if (event.target === link) {
        opened.push(link.href);
        event.preventDefault();
      }
    });
    const click = (options: MouseEventInit) => link.dispatchEvent(new view.window.MouseEvent("click", {
      bubbles: true, cancelable: true, button: 0, detail: 1, ...options,
    }));

    assert.equal(click({}), false);
    assert.equal(click(platform === "MacIntel" ? { ctrlKey: true } : { metaKey: true }), false);
    assert.deepEqual(opened, []);
    click(platform === "MacIntel" ? { metaKey: true } : { ctrlKey: true });
    click({ detail: 0 });
    assert.deepEqual(opened, [url, url]);
  }
});

test("keyboard navigation reaches Raw for malformed rows and preserves the selected view", t => {
  const view = viewer(t);
  const raw = '{"broken": true, "number": -2.5e-3, "unterminated';
  view.load(raw);
  assert.match(view.content.textContent!, /Invalid JSON on line 1/);

  for (const [key, mode] of [["ArrowRight", "tree"], ["End", "raw"], ["ArrowRight", "pretty"], ["ArrowLeft", "raw"]]) {
    const active = view.document.querySelector<HTMLButtonElement>('[aria-selected="true"]')!;
    view.key(active, key);
    const selected = view.document.querySelector('[aria-selected="true"]');
    assert.equal(selected?.id, "tab-" + mode);
    assert.equal(view.document.activeElement, selected);
    assert.equal(view.content.getAttribute("aria-labelledby"), selected?.id);
  }
  assert.equal(view.content.textContent, raw);
  view.load('{"recovered":true}', 2, 2);
  assert.equal(view.content.textContent, '{"recovered":true}');
  view.key(view.byId("tab-raw"), "Home");
  assert.match(view.content.textContent!, /\n  "recovered": true\n/);
});

test("record navigation opens the displayed source line through its breadcrumb", t => {
  const folders = ["data", 'origin & <img src=x>', 'sources "raw"'];
  const fileName = '"><img src=x> & repos.jsonl';
  const view = viewer(t, { fileName, folders });
  const trail = view.document.querySelector(".breadcrumbs")!;
  assert.deepEqual([...trail.querySelectorAll(".breadcrumb-folder, .file-name")].map(node => node.textContent), [...folders, fileName]);
  assert.equal(trail.querySelector("img"), null);
  const source = view.byId("open-source");
  source.click();
  assert.deepEqual(view.sent.at(-1), { type: "openSource", line: 1 });

  view.load("null", 1, 3);
  const input = view.byId<HTMLInputElement>("line");
  const prev = view.byId<HTMLButtonElement>("prev");
  const next = view.byId<HTMLButtonElement>("next");
  assert.equal(prev.disabled, true);
  next.click();
  assert.deepEqual(view.sent.at(-1), { type: "move", delta: 1 });

  view.load("42", 2, 3);
  prev.click();
  assert.deepEqual(view.sent.at(-1), { type: "move", delta: -1 });
  const sent = view.sent.length;
  for (const invalid of ["", "1.5", "4"]) {
    input.value = invalid;
    view.byId("go").click();
  }
  assert.equal(view.sent.length, sent);

  input.value = "3";
  view.key(input, "Enter");
  assert.deepEqual(view.sent.at(-1), { type: "goto", line: 3 });
  source.click();
  assert.deepEqual(view.sent.at(-1), { type: "openSource", line: 2 });
  view.load("true", 3, 3);
  assert.equal(next.disabled, true);
  source.click();
  assert.deepEqual(view.sent.at(-1), { type: "openSource", line: 3 });
});

test("deep records replace the previous preview and remain available in Raw", t => {
  const view = viewer(t);
  const errors: string[] = [];
  view.window.addEventListener("error", event => {
    errors.push(event.message);
    event.preventDefault();
  });
  view.load('{"previous":true}');
  const raw = "[".repeat(10_000) + "0" + "]".repeat(10_000);
  view.load(raw, 2, 2);
  assert.match(view.content.textContent!, /too large or deeply nested/i);
  assert.doesNotMatch(view.content.textContent!, /previous/);
  view.byId("open-source").click();
  assert.deepEqual(view.sent.at(-1), { type: "openSource", line: 2 });

  view.click("tree");
  assert.match(view.content.textContent!, /too large or deeply nested/i);
  view.click("raw");
  assert.equal(view.content.textContent, raw);
  assert.deepEqual(errors, []);
});

test("indexing, errors and empty files pause navigation until a record is available", t => {
  const view = viewer(t);
  const input = view.byId<HTMLInputElement>("line");
  const navigation = ["line", "go", "prev", "next"].map(id => view.byId<HTMLButtonElement>(id));
  const folds = view.byId("fold-controls");
  assert.match(view.content.textContent!, /Building/);
  assert.ok(navigation.every(control => control.disabled));

  for (const [message, detail] of [
    [{ type: "fatal", message: "Permission denied <file>" }, "Permission denied <file>"],
    [{ type: "empty" }, "This file has no lines."],
  ] as const) {
    view.load('{"nested":[1]}', 2, 3);
    assert.ok(navigation.every(control => !control.disabled));
    assert.equal(folds.hidden, false);
    view.receive(message);
    assert.ok(navigation.every(control => control.disabled));
    assert.equal(folds.hidden, true);
    assert.equal(input.value, "");
    assert.ok(view.content.textContent?.includes(detail));
  }
  view.load("null");
  assert.equal(view.content.textContent, "null");
  assert.equal(input.disabled, false);
  assert.equal(folds.hidden, true);
});

test("fold states stay with each view and reset when the row changes", t => {
  const view = viewer(t);
  const raw = '{"nested":{"list":[{"empty":{}},[]]},"tail":true}';
  const toggles = () => [...view.content.querySelectorAll<HTMLButtonElement>(".fold-toggle")];
  const prettyFoldStates = () => toggles().map(button => button.getAttribute("aria-expanded"));
  const openTreeBranches = () => view.content.querySelectorAll("details[open]").length;
  const toggleAll = (expanded: boolean) => view.byId(expanded ? "expand-all" : "collapse-all").click();

  view.load(raw);
  assert.equal(toggles().length, 4); // Empty objects and arrays need no folding control.
  toggles()[1].click();
  assert.deepEqual(prettyFoldStates(), ["true", "false", "true", "true"]);

  view.click("tree");
  assert.equal(openTreeBranches(), 1);
  toggleAll(true);
  assert.equal(openTreeBranches(), 6);
  toggleAll(false);
  assert.equal(openTreeBranches(), 0);
  view.click("raw");
  assert.equal(view.byId("fold-controls").hidden, true);
  view.click("tree");
  assert.equal(openTreeBranches(), 0);

  view.click("pretty");
  const focusedToggle = toggles()[1];
  focusedToggle.focus();
  view.load(raw, 1, 3);
  assert.equal(view.document.activeElement, focusedToggle);
  assert.equal(prettyFoldStates()[1], "false");
  toggleAll(false);
  assert.ok(prettyFoldStates().every(state => state === "false"));
  toggleAll(true);
  assert.ok(prettyFoldStates().every(state => state === "true"));
  toggles()[1].click();
  view.load(raw, 2);
  assert.ok(prettyFoldStates().every(state => state === "true"));
  view.click("tree");
  assert.equal(openTreeBranches(), 1);
});
