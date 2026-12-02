export type ClientMessage =
  | { type: "ready" }
  | { type: "move"; delta: number }
  | { type: "goto"; line: number }
  | { type: "openSource"; line: number };

export type RecordMessage = {
  type: "line";
  line: number;
  lineCount: number;
  raw: string;
  byteLength: number;
  fileSize: number;
};

export type HostMessage =
  | { type: "indexProgress"; bytesRead: number; totalBytes: number }
  | { type: "fatal"; message: string }
  | { type: "empty" }
  | RecordMessage;
