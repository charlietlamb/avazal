import {
  LIST_COLUMN_CREATE,
  viewsOf,
} from "@avazal/slack/mapping/lists/list-columns";
import { Clock, Effect, Option, Ref, Schema } from "effect";
import { ImportApi } from "../import/import-api";
import type { SlackWeb } from "../transport/web-api";
import { checksIn, cleanUp } from "./column-check-steps";
import type {
  ColumnCheckStep,
  ColumnChecksReport,
} from "./column-checks-report";
import { type ListFile, type Probe, probeIn, readList } from "./column-probe";

export const DISPOSABLE_LIST = "F0CD6C1JAF4";

const NEEDS_SERVER = "not run: needs the server OAuth client";

const NOT_RUN = [
  {
    check: 4,
    method: "slackLists.items.update",
    token: "oauth",
    reason: NEEDS_SERVER,
  },
  {
    check: 6,
    method: LIST_COLUMN_CREATE,
    token: "oauth",
    reason: NEEDS_SERVER,
  },
] as const;

export class ColumnChecksRefused extends Schema.TaggedError<ColumnChecksRefused>()(
  "ColumnChecksRefused",
  { listId: Schema.String }
) {}

export const runColumnChecks = (
  listId: string,
  appVersion: string
): Effect.Effect<
  ColumnChecksReport,
  ColumnChecksRefused,
  SlackWeb | ImportApi
> =>
  listId === DISPOSABLE_LIST
    ? Effect.gen(function* () {
        const at = new Date(yield* Clock.currentTimeMillis).toISOString();
        const steps = yield* Ref.make<readonly ColumnCheckStep[]>([]);
        const connections = yield* Effect.flatMap(
          ImportApi,
          (api) => api.connections
        ).pipe(Effect.orElseSucceed(() => []));
        const session = yield* Effect.reduce(
          connections,
          Option.none<{ readonly probe: Probe; readonly file: ListFile }>(),
          (found, { teamId }) => {
            const probe = probeIn(teamId, steps);
            return Option.isSome(found)
              ? Effect.succeed(found)
              : readList(probe, listId, "setup", (file) => ({
                  views: viewsOf(file).length,
                })).pipe(Effect.map(Option.map((file) => ({ probe, file }))));
          }
        );
        const left = yield* Option.match(session, {
          onNone: () => Effect.succeed([]),
          onSome: ({ probe, file }) =>
            Effect.zipRight(
              Option.match(Option.fromNullable(viewsOf(file)[0]), {
                onNone: () => Effect.void,
                onSome: (view) => checksIn(probe, listId, view.id),
              }),
              cleanUp(probe, listId)
            ),
        });
        return {
          appVersion,
          at,
          listId,
          session: Option.isSome(session),
          steps: yield* Ref.get(steps),
          notRun: NOT_RUN,
          left,
        };
      }).pipe(Effect.withSpan("SlackColumnChecks.run"))
    : Effect.fail(new ColumnChecksRefused({ listId }));
