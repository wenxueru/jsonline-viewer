# JSONLine Viewer

**English** · [简体中文](README.zh-CN.md)

Preview `.jsonl` and `.ndjson` files one record at a time in VS Code. The preview is read-only and follows the active theme.

| Dark | Light |
| --- | --- |
| ![Dark preview](resources/preview.png) | ![Light preview](resources/preview-light.png) |

## Open and navigate

1. Open a JSON Lines file, put the cursor on a record, and click **Preview** in the editor toolbar. You can also run **JSONLine Viewer: Preview** from the Command Palette. [Try the sample file](examples/sample.jsonl).
2. Use the arrows in the preview to move between records, or enter a **Record** number and click **Go**. The preview also follows the source cursor and unsaved edits.
3. Click the filename in the breadcrumb to jump to the displayed record in the source editor.

For large files, run **JSONLine Viewer: Open File**. It indexes byte offsets in a single scan and reads the selected record as you navigate.

## Choose a view

| View | What you can do |
| --- | --- |
| **Pretty** | Read indented JSON with syntax highlighting. Line breaks and tabs in strings appear as whitespace. |
| **Tree** | Explore nested fields and arrays. |
| **Raw** | Read the original line, including whitespace, escapes, duplicate keys, and numeric precision. Use this view to inspect a line that fails to parse. |

- In **Pretty** and **Tree**, fold individual objects or arrays, or use **Expand all** and **Collapse all**. Each view keeps its folding state for the current record.
- Open HTTP(S) links with **⌘ + click** on macOS or **Ctrl + click** on Windows and Linux. Drag to select link text for copying.
- For VS Code’s built-in JSON folding, bracket matching, diagnostics, and Find, run **JSONLine Viewer: Native JSON Preview** with the source editor active. Use its title-bar arrows or **Go to Row...** to change records.

## Install

The extension runs on VS Code 1.85 or later. Building the VSIX requires Node.js 20 or later.

```sh
npm ci
npm run package
```

- **Local VS Code.** Run `code --install-extension ./large-jsonl-viewer.vsix --force`.
- **Remote SSH.** Run **Extensions: Install from VSIX...** in the connected window and select `large-jsonl-viewer.vsix`. Install it on the SSH host that holds the file.

Run **Developer: Reload Window** in the window where you installed the extension.

## Development

- `npm run compile` builds the extension into `dist/`.
- `npm test` compiles and tests file indexing and preview behavior.
- `npm run package` cleans, tests, and builds `large-jsonl-viewer.vsix`.
- `npm run clean` removes the build output and VSIX.

[MIT License](LICENSE)
