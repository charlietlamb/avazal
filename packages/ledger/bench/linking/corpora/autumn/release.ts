import { Schema } from "effect";
import { retime } from "./retime";
import { type ExportRow, threadKey, withoutOrphans } from "./row";
import { type SourceMessage, toRows } from "./rows";
import type { Scrubber } from "./scrub";
import { releasable, type Sensitive } from "./verify";

export const CHANNEL_KINDS = ["public", "private", "shared"] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];

const Slice = Schema.Struct({
  read: Schema.NonNegativeInt,
  dropped: Schema.NonNegativeInt,
  orphaned: Schema.NonNegativeInt,
  exported: Schema.NonNegativeInt,
});
type Slice = typeof Slice.Type;

export const Slices = Schema.Struct({
  roots: Slice,
  replies: Slice,
  public: Slice,
  private: Slice,
  shared: Slice,
  threads: Schema.Struct({
    read: Schema.NonNegativeInt,
    complete: Schema.NonNegativeInt,
    partial: Schema.NonNegativeInt,
    lost: Schema.NonNegativeInt,
  }),
});
export type Slices = typeof Slices.Type;

export interface ReleaseInput {
  readonly channelOf: ReadonlyMap<string, string>;
  readonly kindOf: ReadonlyMap<string, ChannelKind>;
  readonly messages: readonly SourceMessage[];
  readonly scrubber: Scrubber;
  readonly sensitive: Sensitive;
}

const sliceOf = (
  read: readonly ExportRow[],
  kept: ReadonlySet<ExportRow>,
  exported: ReadonlySet<ExportRow>
): Slice => ({
  read: read.length,
  dropped: read.filter((row) => !kept.has(row)).length,
  orphaned: read.filter((row) => kept.has(row) && !exported.has(row)).length,
  exported: read.filter((row) => exported.has(row)).length,
});

const slicesOf = (
  read: readonly ExportRow[],
  kept: ReadonlySet<ExportRow>,
  exported: ReadonlySet<ExportRow>,
  kindOf: ReadonlyMap<string, ChannelKind>
): Slices => {
  const where = (keep: (row: ExportRow) => boolean) =>
    sliceOf(read.filter(keep), kept, exported);
  const threads = [...Map.groupBy(read, threadKey).values()].map(
    (thread) => thread.filter((row) => exported.has(row)).length / thread.length
  );
  const ofKind = (kind: ChannelKind) =>
    where((row) => (kindOf.get(row.channel) ?? "public") === kind);
  return {
    roots: where((row) => row.thread_ts === null),
    replies: where((row) => row.thread_ts !== null),
    public: ofKind("public"),
    private: ofKind("private"),
    shared: ofKind("shared"),
    threads: {
      read: threads.length,
      complete: threads.filter((share) => share === 1).length,
      partial: threads.filter((share) => share > 0 && share < 1).length,
      lost: threads.filter((share) => share === 0).length,
    },
  };
};

export const release = ({
  channelOf,
  kindOf,
  messages,
  scrubber,
  sensitive,
}: ReleaseInput) => {
  const read = toRows(messages, channelOf, scrubber);
  const { kept, dropped } = releasable(read, sensitive);
  const exported = withoutOrphans(kept);
  return {
    exported,
    rows: retime(exported, scrubber.timeOffsetSeconds),
    droppedByReleaseCheck: dropped,
    skipped: messages.length - read.length,
    slices: slicesOf(read, new Set(kept), new Set(exported), kindOf),
  };
};
