<div align="center">
  <img src="resources/icon.png" alt="JSONLine Viewer 标志" width="104" height="104">
  <h1>JSONLine Viewer</h1>
  <p><strong>在 VS Code 中逐条预览大型 JSON Lines 文件。</strong></p>
  <p>支持 <code>.jsonl</code> 和 <code>.ndjson</code>，只读浏览。</p>
  <p>
    <a href="https://github.com/wenxueru/jsonline-viewer/releases/latest"><img src="https://img.shields.io/github/v/release/wenxueru/jsonline-viewer?color=1677C8" alt="GitHub 最新版本"></a>
    <img src="https://img.shields.io/badge/VS_Code-1.85%2B-1677C8" alt="VS Code 1.85 或更高版本">
    <a href="https://github.com/wenxueru/jsonline-viewer/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-22845E" alt="Apache 2.0 许可证"></a>
  </p>
  <p>
    <a href="https://github.com/wenxueru/jsonline-viewer/releases/latest/download/large-jsonl-viewer.vsix"><strong>下载 VSIX</strong></a>
    · <a href="#快速开始">快速开始</a>
    · <a href="https://github.com/wenxueru/jsonline-viewer/blob/main/README.md">English</a>
  </p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/wenxueru/jsonline-viewer/main/resources/preview.png">
    <img src="resources/preview-light.png" alt="Pretty 预览中的源文件路径、可点击的网址和已折叠的对象" width="880">
  </picture>
</div>

## 快速开始

1. 下载 [`large-jsonl-viewer.vsix`](https://github.com/wenxueru/jsonline-viewer/releases/latest/download/large-jsonl-viewer.vsix)，在 VS Code 中依次运行 **Extensions: Install from VSIX...** 和 **Developer: Reload Window**。使用 Remote SSH 时，在已连接的窗口执行。
2. 打开 `.jsonl` 或 `.ndjson` 文件，点击编辑器工具栏的 **Preview**。[试用示例文件。](examples/sample.jsonl)
3. 用箭头切换记录，或输入 **Record** 序号后点击 **Go**。预览会跟随源文件中的光标和未保存的编辑。点击预览顶部的文件名，即可跳回当前记录所在的行。

浏览大文件时，从命令面板运行 **JSONLine Viewer: Open File**。扩展先建立字节偏移索引，切换时仅读取选中的记录。

## 选择视图

| 视图 | 适合做什么 |
| --- | --- |
| **Pretty** | 阅读缩进和高亮后的 JSON，直接查看字符串里的换行和制表符，也可以折叠对象与数组。 |
| **Tree** | 逐层查看嵌套字段和数组。 |
| **Raw** | 查看原始记录，包括格式有误的 JSON，保留空白、转义、重复键和数字写法。 |

Pretty 和 Tree 各自保留当前记录的折叠状态。在 macOS 上用 **⌘ + 左键** 打开 HTTP(S) 链接，在 Windows 和 Linux 上用 **Ctrl + 左键**。

需要 VS Code 原生的 JSON 折叠、括号匹配、诊断和查找时，在源文件编辑器中运行 **JSONLine Viewer: Native JSON Preview**。

## 从源码构建

使用 Node.js 22 或更高版本。

```sh
npm ci
npm run package
code --install-extension ./large-jsonl-viewer.vsix --force
```

`npm run package` 会先运行测试，再生成 VSIX。单独运行测试用 `npm test`，清理构建产物用 `npm run clean`。

## 许可证

[Apache 2.0 许可证](LICENSE)
