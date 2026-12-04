<div align="center">
  <img src="resources/icon.png" alt="JSONLine Viewer logo" width="104" height="104">
  <h1>JSONLine Viewer</h1>
  <p><strong>Preview large JSON Lines files, one record at a time.</strong></p>
  <p>A read-only VS Code extension for <code>.jsonl</code> and <code>.ndjson</code>.</p>
  <p>
    <a href="https://github.com/wenxueru/jsonline-viewer/releases/latest"><img src="https://img.shields.io/github/v/release/wenxueru/jsonline-viewer?color=1677C8" alt="Latest GitHub release"></a>
    <img src="https://img.shields.io/badge/VS_Code-1.85%2B-1677C8" alt="VS Code 1.85 or later">
    <a href="https://github.com/wenxueru/jsonline-viewer/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-22845E" alt="Apache License 2.0"></a>
  </p>
  <p>
    <a href="https://github.com/wenxueru/jsonline-viewer/releases/latest/download/large-jsonl-viewer.vsix"><strong>Download VSIX</strong></a>
    · <a href="#quick-start">Quick start</a>
    · <a href="https://github.com/wenxueru/jsonline-viewer/blob/main/README.zh-CN.md">简体中文</a>
  </p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/wenxueru/jsonline-viewer/main/resources/preview.png">
    <img src="resources/preview-light.png" alt="Pretty view showing a source breadcrumb, a clickable URL, and a folded object" width="880">
  </picture>
</div>

## Quick start

1. Download [`large-jsonl-viewer.vsix`](https://github.com/wenxueru/jsonline-viewer/releases/latest/download/large-jsonl-viewer.vsix), then run **Extensions: Install from VSIX...** and **Developer: Reload Window** in VS Code. For Remote SSH, run both commands in the connected window.
2. Open a `.jsonl` or `.ndjson` file and click **Preview** in the editor toolbar. [Try the sample file.](examples/sample.jsonl)
3. Use the arrows or enter a **Record** number and click **Go**. The preview follows the source cursor and unsaved edits. Click its filename to jump back to the displayed record.

For large files, run **JSONLine Viewer: Open File** from the Command Palette. The extension indexes byte offsets up front and reads only the selected record as you browse.

## Choose a view

| View | Use it to |
| --- | --- |
| **Pretty** | Read indented JSON with syntax highlighting, visible line breaks and tabs in strings, and collapsible objects and arrays. |
| **Tree** | Explore nested fields and arrays one level at a time. |
| **Raw** | Inspect the exact source line, including malformed JSON, whitespace, escapes, duplicate keys, and number literals. |

Pretty and Tree remember their folding state for the current record. Open HTTP(S) links with **⌘ + click** on macOS or **Ctrl + click** on Windows and Linux.

For VS Code’s built-in JSON folding, bracket matching, diagnostics, and Find, run **JSONLine Viewer: Native JSON Preview** with the source editor active.

## Build from source

Use Node.js 22 or later.

```sh
npm ci
npm run package
code --install-extension ./large-jsonl-viewer.vsix --force
```

`npm run package` runs the tests before building the VSIX. Run `npm test` for tests alone and `npm run clean` to remove generated files.

## License

[Apache License 2.0](LICENSE)
