import { Effect, Option, Schema } from "effect";
import {
  InboxFile,
  MAX_THREAD_EVENTS,
  MAX_THREAD_FILES,
} from "../../schema/inbox-get";
import type { LedgerEvent } from "../../schema/ledger-event";
import { openEvents } from "../../store/event-reader";
import type { LedgerDb } from "../../store/ledger-db";
import type { WorkScope } from "../../store/work-repository";
import { workEvents } from "../../store/work-trail-repository";

const decodeFiles = Schema.decodeUnknownOption(Schema.Array(InboxFile));

const filesOf = (events: readonly LedgerEvent[]) =>
  events
    .flatMap((event) =>
      Option.getOrElse(
        decodeFiles((event.data as { files?: unknown } | undefined)?.files),
        () => []
      )
    )
    .slice(0, MAX_THREAD_FILES);

export const threadOf = (db: LedgerDb, scope: WorkScope, root: string) =>
  Effect.gen(function* () {
    const { rows } = yield* workEvents(db, scope, [root]);
    const opened = yield* openEvents(
      rows.slice(0, MAX_THREAD_EVENTS),
      "detailed"
    );
    const thread = opened.map(({ event }) => event);
    return { thread, files: filesOf(thread) };
  });
