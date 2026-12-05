import { createHash } from "node:crypto";
import { Schema } from "effect";

export const contentHash = (content: string | Uint8Array) =>
  createHash("sha256").update(content).digest("hex");

export const ExportRow = Schema.Struct({
  ts: Schema.String,
  thread_ts: Schema.NullOr(Schema.String),
  channel: Schema.String,
  author: Schema.String,
  text: Schema.String,
});
export type ExportRow = typeof ExportRow.Type;

const ExportLine = Schema.parseJson(ExportRow);
export const encodeLine = Schema.encodeSync(ExportLine);
export const decodeLine = Schema.decodeUnknownSync(ExportLine);

export const rootOf = (row: ExportRow) => row.thread_ts ?? row.ts;
