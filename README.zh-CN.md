# JSONLine Viewer

[English](README.md) · **简体中文**

在 VS Code 中逐条预览 `.jsonl` 和 `.ndjson` 文件。预览只读，随 VS Code 主题切换。

| 深色 | 浅色 |
| --- | --- |
| ![深色预览](resources/preview.png) | ![浅色预览](resources/preview-light.png) |

## 打开和定位记录

1. 打开 JSON Lines 文件，将光标放在一条记录上，再点击编辑器工具栏的 **Preview**。也可以在命令面板运行 **JSONLine Viewer: Preview**。[打开示例文件](examples/sample.jsonl)。
2. 用预览中的箭头切换记录，或输入 **Record** 序号后点击 **Go**。预览也会跟随源文件中的光标和未保存的编辑。
3. 点击路径导航中的文件名，回到源文件中当前记录所在的行。

浏览大文件时，运行 **JSONLine Viewer: Open File**。扩展扫描一次文件来建立字节偏移索引，切换记录时只读取对应的行。

## 选择视图

| 视图 | 用途 |
| --- | --- |
| **Pretty** | 阅读有缩进和语法高亮的 JSON。字符串中的换行和制表符会显示为实际空白。 |
| **Tree** | 逐层查看嵌套字段和数组。 |
| **Raw** | 查看原文，保留空白、转义、重复键和原始数字精度。遇到解析错误时，可用这个视图检查出错行。 |

- 在 **Pretty** 和 **Tree** 中，可以逐个折叠对象或数组，也可以用 **Expand all** 和 **Collapse all** 批量操作。切换视图时，各自保留当前记录的折叠状态。
- 在 macOS 上按 **⌘ + 左键** 打开 HTTP(S) 链接，在 Windows 和 Linux 上按 **Ctrl + 左键**。拖选链接文字即可复制。
- 要使用 VS Code 原生的 JSON 折叠、括号匹配、诊断和查找，在源文件编辑器中运行 **JSONLine Viewer: Native JSON Preview**。用标题栏箭头或 **Go to Row...** 切换记录。

## 安装

扩展支持 VS Code 1.85 及以上版本。从源码构建 VSIX 需要 Node.js 20 或更高版本。

```sh
npm ci
npm run package
```

- **本机 VS Code**。运行 `code --install-extension ./large-jsonl-viewer.vsix --force`。
- **Remote SSH**。在已连接的窗口运行 **Extensions: Install from VSIX...**，选择 `large-jsonl-viewer.vsix`，将扩展安装到文件所在的 SSH 主机。

安装后，在该窗口运行 **Developer: Reload Window**。

## 开发

- `npm run compile` 将扩展编译到 `dist/`。
- `npm test` 编译并测试文件索引和预览交互。
- `npm run package` 清理、测试并生成 `large-jsonl-viewer.vsix`。
- `npm run clean` 删除构建产物和安装包。

[MIT 许可证](LICENSE)
