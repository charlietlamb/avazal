import { createHash } from "node:crypto";
import { Schema } from "effect";

const SLACK_TS = /^\d{9,11}\.\d{6}$/u;

export const isSlackTs = (value: string) => SLACK_TS.test(value);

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
export const decodeLine = Schema.decodeUnknownOption(ExportLine);

export const rootOf = (row: ExportRow) => row.thread_ts ?? row.ts;

export const threadKey = (row: ExportRow) => `${row.channel} ${rootOf(row)}`;

export const withoutOrphans = <R extends ExportRow>(rows: readonly R[]) => {
  const roots = new Set(
    rows.filter((row) => row.thread_ts === null).map(threadKey)
  );
  return rows.filter((row) => roots.has(threadKey(row)));
};
