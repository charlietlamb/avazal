import { Effect } from "effect";
import type { ListFormat } from "../schema/ledger-event";
import type { LogFilter } from "../schema/log-filters";
import { openEvents } from "./event-reader";
import type { LedgerDb } from "./ledger-db";
import { tailPage } from "./tail-repository";
import { readWatermark } from "./watermark";

export interface TailRead {
  readonly db: LedgerDb;
  readonly filter: LogFilter;
  readonly format: ListFormat;
  readonly limit: number;
  readonly orgId: string;
  readonly viewer: string | null;
}

export const readTailPage = (
  read: TailRead,
  after: number,
  watermark: number
) =>
  Effect.gen(function* () {
    const { db, limit, format, filter } = read;
    const page = yield* tailPage(db, read, after, watermark, limit, filter);
    const next =
      page.length === limit ? (page.at(-1)?.seq ?? watermark) : watermark;
    const opened = yield* openEvents(page, format);
    return { events: opened.map(({ event }) => event), next };
  });

export const readTailAfter = (read: TailRead, after: number) =>
  Effect.flatMap(readWatermark(read.db, read.orgId), (watermark) =>
    after >= watermark
      ? Effect.succeed({ items: [], nextSeq: after })
      : Effect.map(readTailPage(read, after, watermark), (page) => ({
          items: page.events,
          nextSeq: page.next,
        }))
  );
