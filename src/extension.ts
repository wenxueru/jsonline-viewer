import { basename, sep } from "node:path";
import * as vscode from "vscode";
import { IndexedLineFile, type IndexProgress } from "./lineFile";
import { viewerHtml } from "./viewerHtml";
import type { ClientMessage, HostMessage } from "./viewerProtocol";

export function activate(context: vscode.ExtensionContext): void {
  const nativePreview = new NativePreviewProvider();
  const panels = new Map<string, ViewerPanel>();

  async function openViewer(
    uri: vscode.Uri,
    line = 1,
    column = vscode.ViewColumn.Active,
    document?: vscode.TextDocument,
  ): Promise<void> {
    if (uri.scheme !== "file") {
      void vscode.window.showErrorMessage("JSONLine Viewer currently supports local and remote filesystem paths only.");
      return;
    }
    const key = uri.toString();
    document ??= vscode.workspace.textDocuments.find(candidate => candidate.uri.toString() === key);
    const existing = panels.get(key);
    if (existing) {
      await existing.reveal(column, line, document);
      return;
    }
    const viewer = new ViewerPanel(uri, column, line, document, () => panels.delete(key));
    panels.set(key, viewer);
    await viewer.goToLine(line);
  }

  function syncDocument(document: vscode.TextDocument, line?: number): void {
    panels.get(document.uri.toString())?.syncDocument(document, line);
    nativePreview.syncDocument(document, line);
  }

  context.subscriptions.push(
    nativePreview,
    vscode.workspace.registerTextDocumentContentProvider(NativePreviewProvider.scheme, nativePreview),
    vscode.window.onDidChangeTextEditorSelection(({ textEditor, selections }) => {
      syncDocument(textEditor.document, selections[0].active.line + 1);
    }),
    vscode.workspace.onDidChangeTextDocument(({ document }) => syncDocument(document)),
    vscode.workspace.onDidSaveTextDocument(document => {
      panels.get(document.uri.toString())?.savedDocument(document);
      nativePreview.invalidateIndex(document.uri);
    }),
    vscode.workspace.onDidCloseTextDocument(document => {
      panels.get(document.uri.toString())?.source.closeDocument(document);
      nativePreview.closeDocument(document);
    }),
    { dispose: () => { for (const panel of panels.values()) panel.dispose(); } },
    vscode.commands.registerCommand("largeJsonlViewer.open", async (resource?: vscode.Uri) => {
      const uri = resource ?? (await vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: { "JSON Lines": ["jsonl", "ndjson"], "All Files": ["*"] },
        title: "Open a JSONL or NDJSON file",
      }))?.[0];
      if (!uri) return;
      await openViewer(uri);
    }),
    vscode.commands.registerCommand("largeJsonlViewer.preview", async (resource?: vscode.Uri) => {
      const editor = vscode.window.activeTextEditor;
      const uri = resource ?? editor?.document.uri;
      if (!uri || !isJsonLinesFile(uri)) {
        void vscode.window.showErrorMessage("Open a .jsonl or .ndjson file before starting JSONLine Preview.");
        return;
      }
      const sourceEditor = editor?.document.uri.toString() === uri.toString() ? editor : undefined;
      await openViewer(
        uri,
        sourceEditor ? sourceEditor.selection.active.line + 1 : 1,
        vscode.ViewColumn.Beside,
        sourceEditor?.document,
      );
    }),
    vscode.commands.registerCommand("largeJsonlViewer.previewJson", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || !isJsonLinesFile(editor.document.uri) || editor.document.uri.scheme !== "file") return;
      await nativePreview.open(editor.document.uri, editor.selection.active.line + 1, editor.document);
    }),
    vscode.commands.registerCommand("largeJsonlViewer.previewPrevious", () => nativePreview.move(-1)),
    vscode.commands.registerCommand("largeJsonlViewer.previewNext", () => nativePreview.move(1)),
    vscode.commands.registerCommand("largeJsonlViewer.previewGoToLine", () => nativePreview.goToLine()),
  );
}

function isJsonLinesFile(uri: vscode.Uri): boolean {
  const path = uri.path.toLowerCase();
  return path.endsWith(".jsonl") || path.endsWith(".ndjson");
}

interface NativePreviewSession {
  readonly source: PreviewSource;
  readonly preview: vscode.Uri;
  lineCount: number;
  line: number;
  content: string;
  request: number;
}

function documentJsonlLineCount(document: vscode.TextDocument): number {
  return document.lineAt(document.lineCount - 1).text === ""
    ? document.lineCount - 1
    : document.lineCount;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatJsonRow(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2) + "\n";
  } catch {
    // Keeping the original row lets VS Code's JSON diagnostics point at the parse problem.
    return raw + "\n";
  }
}

/** Reads unsaved edits from the source editor and falls back to disk when it closes. */
class PreviewSource {
  private pendingIndex?: Promise<IndexedLineFile>;

  constructor(readonly uri: vscode.Uri, public document?: vscode.TextDocument) {}

  invalidateIndex(): void {
    this.pendingIndex = undefined;
  }

  closeDocument(document: vscode.TextDocument): void {
    if (this.document === document) this.document = undefined;
  }

  async index(onProgress?: (progress: IndexProgress) => void): Promise<IndexedLineFile> {
    if (!this.pendingIndex) {
      const started = IndexedLineFile.open(this.uri.fsPath, onProgress && (progress => {
        if (this.pendingIndex === started) onProgress(progress);
      }));
      this.pendingIndex = started;
    }
    const pending = this.pendingIndex;
    try {
      const indexed = await pending;
      return this.pendingIndex === pending ? indexed : this.index(onProgress);
    } catch (error) {
      if (this.pendingIndex === pending) this.invalidateIndex();
      throw error;
    }
  }
}

/** Presents one JSONL record as a native, read-only VS Code JSON document. */
class NativePreviewProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {
  static readonly scheme = "jsonline-preview";

  private readonly changed = new vscode.EventEmitter<vscode.Uri>();
  private readonly sessions = new Map<string, NativePreviewSession>();
  private readonly status: vscode.StatusBarItem;
  private readonly disposables: vscode.Disposable[];

  readonly onDidChange = this.changed.event;

  constructor() {
    this.status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.status.command = "largeJsonlViewer.previewGoToLine";
    this.disposables = [
      this.changed,
      this.status,
      vscode.window.onDidChangeActiveTextEditor(() => this.refreshStatus()),
    ];
  }

  syncDocument(document: vscode.TextDocument, line?: number): void {
    const session = this.sessions.get(document.uri.toString());
    if (!session) return;
    session.source.document = document;
    void this.update(session, line ?? session.line);
  }

  invalidateIndex(uri: vscode.Uri): void {
    this.sessions.get(uri.toString())?.source.invalidateIndex();
  }

  closeDocument(document: vscode.TextDocument): void {
    const session = this.sessionForPreview(document.uri);
    if (session) {
      this.sessions.delete(session.source.uri.toString());
    } else {
      this.sessions.get(document.uri.toString())?.source.closeDocument(document);
    }
  }

  provideTextDocumentContent(uri: vscode.Uri): string {
    return this.sessionForPreview(uri)?.content ?? "null\n";
  }

  async open(source: vscode.Uri, line: number, sourceDocument: vscode.TextDocument): Promise<void> {
    const sourceKey = source.toString();
    let session = this.sessions.get(sourceKey);
    if (!session) {
      const preview = vscode.Uri.from({
        scheme: NativePreviewProvider.scheme,
        path: `/${basename(source.fsPath)}.preview.json`,
        query: Buffer.from(sourceKey).toString("base64url"),
      });
      session = {
        source: new PreviewSource(source, sourceDocument),
        preview,
        lineCount: 0,
        line: 1,
        content: "null\n",
        request: 0,
      };
      this.sessions.set(sourceKey, session);
    } else {
      session.source.document = sourceDocument;
    }

    await this.update(session, line);
    const document = await vscode.workspace.openTextDocument(session.preview);
    await vscode.window.showTextDocument(document, {
      viewColumn: vscode.ViewColumn.Beside,
      preview: false,
      preserveFocus: false,
    });
    this.refreshStatus();
  }

  async move(delta: number): Promise<void> {
    const session = this.activeSession();
    if (!session) return;
    await this.update(session, session.line + delta);
  }

  async goToLine(): Promise<void> {
    const session = this.activeSession();
    if (!session?.lineCount) return;
    const value = await vscode.window.showInputBox({
      prompt: `Go to JSONL row (1-${session.lineCount})`,
      value: String(session.line),
      validateInput: (input) => {
        const line = Number(input);
        return Number.isInteger(line) && line >= 1 && line <= session.lineCount
          ? undefined
          : `Enter a whole number from 1 to ${session.lineCount}.`;
      },
    });
    if (value !== undefined) await this.update(session, Number(value));
  }

  dispose(): void {
    for (const disposable of this.disposables) disposable.dispose();
    this.sessions.clear();
  }

  private async update(session: NativePreviewSession, requestedLine: number): Promise<void> {
    const request = ++session.request;
    session.line = requestedLine;
    try {
      const document = session.source.document;
      const indexed = document ? undefined : await session.source.index();
      if (request !== session.request) return;
      const lineCount = document ? documentJsonlLineCount(document) : indexed!.lineCount;
      const line = Math.max(1, Math.min(lineCount, requestedLine));
      session.line = line;
      const raw = lineCount === 0
        ? "null"
        : document?.lineAt(line - 1).text ?? await indexed!.readLine(line);
      if (request !== session.request) return;
      session.lineCount = lineCount;
      session.content = formatJsonRow(raw);
      this.changed.fire(session.preview);
      this.refreshStatus();
    } catch (error) {
      if (request === session.request) void vscode.window.showErrorMessage(errorMessage(error));
    }
  }

  private activeSession(): NativePreviewSession | undefined {
    const uri = vscode.window.activeTextEditor?.document.uri;
    return uri ? this.sessionForPreview(uri) : undefined;
  }

  private sessionForPreview(uri: vscode.Uri): NativePreviewSession | undefined {
    if (uri.scheme !== NativePreviewProvider.scheme) return undefined;
    const sourceKey = Buffer.from(uri.query, "base64url").toString();
    const session = this.sessions.get(sourceKey);
    return session?.preview.toString() === uri.toString() ? session : undefined;
  }

  private refreshStatus(): void {
    const session = this.activeSession();
    if (!session) {
      this.status.hide();
      return;
    }
    const line = session.lineCount ? session.line : 0;
    this.status.text = `$(json) JSONL ${line}/${session.lineCount}`;
    this.status.tooltip = "Current JSONL row — click to go to another row";
    this.status.show();
  }
}

class ViewerPanel {
  readonly source: PreviewSource;
  private readonly panel: vscode.WebviewPanel;
  private currentLine: number;
  private fileSize?: number;
  private request = 0;

  constructor(
    uri: vscode.Uri,
    column: vscode.ViewColumn,
    line: number,
    document: vscode.TextDocument | undefined,
    onDispose: () => void,
  ) {
    this.source = new PreviewSource(uri, document);
    this.currentLine = line;
    const fileName = basename(uri.fsPath);
    this.panel = vscode.window.createWebviewPanel(
      "largeJsonlViewer",
      "Preview: " + fileName,
      column,
      { enableScripts: true, retainContextWhenHidden: false },
    );
    const receive = this.panel.webview.onDidReceiveMessage((message: ClientMessage) => void this.receive(message));
    this.panel.onDidDispose(() => {
      this.request++;
      receive.dispose();
      onDispose();
    });
    // Workspace-relative paths use forward slashes, including on Windows.
    const pathSeparator = sep === "\\" ? /[\\/]/ : "/";
    const pathParts = vscode.workspace.asRelativePath(uri).split(pathSeparator).filter(Boolean);
    this.panel.webview.html = viewerHtml(fileName, pathParts.slice(0, -1));
  }

  async reveal(column: vscode.ViewColumn, line: number, document?: vscode.TextDocument): Promise<void> {
    if (document) this.source.document = document;
    this.panel.reveal(column);
    await this.goToLine(line);
  }

  syncDocument(document: vscode.TextDocument, line = this.currentLine): void {
    this.source.document = document;
    void this.goToLine(line);
  }

  savedDocument(document: vscode.TextDocument): void {
    this.source.invalidateIndex();
    this.fileSize = undefined;
    this.syncDocument(document);
  }

  dispose(): void {
    this.panel.dispose();
  }

  private async receive(message: ClientMessage): Promise<void> {
    switch (message.type) {
      case "ready": await this.goToLine(this.currentLine); break;
      case "openSource": await this.openSource(message.line); break;
      case "move": await this.goToLine(this.currentLine + message.delta); break;
      case "goto": await this.goToLine(message.line); break;
    }
  }

  private async openSource(line: number): Promise<void> {
    const uri = this.source.uri;
    const sourceKey = uri.toString();
    const existingColumn = vscode.window.tabGroups.all.find(group => group.tabs.some(tab =>
      tab.input instanceof vscode.TabInputText && tab.input.uri.toString() === sourceKey,
    ))?.viewColumn;
    const position = new vscode.Position(line - 1, 0);
    const options: vscode.TextDocumentShowOptions = {
      viewColumn: existingColumn ?? vscode.ViewColumn.Beside,
      selection: new vscode.Range(position, position),
      preview: false,
    };
    try {
      await vscode.commands.executeCommand("vscode.open", uri, options);
    } catch (error) {
      void vscode.window.showErrorMessage("Unable to open the source file. " + errorMessage(error));
    }
  }

  async goToLine(requestedLine: number): Promise<void> {
    const request = ++this.request;
    this.currentLine = Math.max(1, requestedLine);
    try {
      const document = this.source.document;
      const indexed = document ? undefined : await this.source.index(progress => {
        if (!this.source.document) this.post({ type: "indexProgress", ...progress });
      });
      const fileSize = indexed?.size ?? this.fileSize ?? (await vscode.workspace.fs.stat(this.source.uri)).size;
      if (request !== this.request) return;
      this.fileSize = fileSize;
      const lineCount = document ? documentJsonlLineCount(document) : indexed!.lineCount;
      if (lineCount === 0) {
        this.post({ type: "empty" });
        return;
      }
      const line = Math.min(lineCount, this.currentLine);
      this.currentLine = line;
      const raw = document?.lineAt(line - 1).text ?? await indexed!.readLine(line);
      if (request === this.request) {
        this.post({
          type: "line",
          line,
          lineCount,
          fileSize,
          byteLength: Buffer.byteLength(raw),
          raw,
        });
      }
    } catch (error) {
      if (request === this.request) this.post({ type: "fatal", message: errorMessage(error) });
    }
  }

  private post(message: HostMessage): void {
    void this.panel.webview.postMessage(message);
  }
}
