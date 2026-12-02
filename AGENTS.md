# JSONLine Viewer maintenance

- Keep the extension read-only. Preserve public commands, source-editor synchronization, and native JSON preview.
- For file-backed browsing, index byte offsets and read only the selected record.
- Preserve Raw text exactly, including whitespace, escapes, duplicate keys, and numeric precision. Keep fold state per record across view switches.
- Keep inline webview functions self-contained and browser state local to each viewer.
- Test observable workflows and regressions. Keep the English and Chinese READMEs aligned.
- Run `npm test` for tests or `npm run package` to test and build the VSIX. After verification, replace the installed extension directly. Keep no backup of the previous version. Use `npm run clean` to remove generated output.
