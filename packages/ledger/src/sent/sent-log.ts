import { Context, type Effect } from "effect";

export interface SentEntry {
  readonly channel: string;
  readonly orgId: string;
  readonly personId?: string;
  readonly reason: string;
  readonly refs?: readonly string[];
  readonly sourceId: string;
  readonly text: string;
  readonly threadTs?: string;
  readonly ts?: string;
}

export class SentLog extends Context.Tag("@avazal/ledger/SentLog")<
  SentLog,
  {
    readonly record: (entry: SentEntry) => Effect.Effect<void>;
  }
>() {}
