import {
  DISPOSABLE_SLACK_LIST,
  type SlackOAuthCheck,
} from "@avazal/schema/api/chat/slack-column-checks";
import {
  columnsOf,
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

const NOT_RUN = [
  { check: 4, method: "slackLists.items.update", token: "oauth" },
  { check: 6, method: LIST_COLUMN_CREATE, token: "oauth" },
] as const;

interface Session {
  readonly file: ListFile;
  readonly probe: Probe;
  readonly workspaceId: string;
}

const notRun = (reason: string): ColumnChecksReport["notRun"] =>
  NOT_RUN.map((entry) => ({ ...entry, reason: `not run: ${reason}` }));

const stepOf = ({ error, ...check }: SlackOAuthCheck): ColumnCheckStep => ({
  ...check,
  ...(error === null ? {} : { error }),
});

const serverChecks = (
  { workspaceId }: Session,
  listId: string,
  steps: Ref.Ref<readonly ColumnCheckStep[]>
) =>
  Effect.flatMap(ImportApi, (api) =>
    api.columnChecks(workspaceId, listId)
  ).pipe(
    Effect.flatMap((checks) =>
      Ref.update(steps, (all) => [...all, ...checks.map(stepOf)])
    ),
    Effect.as<ColumnChecksReport["notRun"]>([]),
    Effect.catchAll((error) =>
      Effect.succeed(
        notRun(
          error._tag === "ImportApiFailed"
            ? `the server answered ${error.status}`
            : "the server answer was malformed"
        )
      )
    )
  );

const runSession = (
  session: Session,
  listId: string,
  steps: Ref.Ref<readonly ColumnCheckStep[]>
) =>
  Effect.gen(function* () {
    const skipped = yield* serverChecks(session, listId, steps);
    yield* Option.match(Option.fromNullable(viewsOf(session.file)[0]), {
      onNone: () => Effect.void,
      onSome: (view) => checksIn(session.probe, listId, view.id),
    });
    const baseline = new Set(columnsOf(session.file).map(({ key }) => key));
    const left = yield* cleanUp(session.probe, listId, baseline);
    return { skipped, left };
  });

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
  listId === DISPOSABLE_SLACK_LIST
    ? Effect.gen(function* () {
        const at = new Date(yield* Clock.currentTimeMillis).toISOString();
        const steps = yield* Ref.make<readonly ColumnCheckStep[]>([]);
        const connections = yield* Effect.flatMap(
          ImportApi,
          (api) => api.connections
        ).pipe(Effect.orElseSucceed(() => []));
        const session = yield* Effect.reduce(
          connections,
          Option.none<Session>(),
          (found, { teamId, workspaceId }) => {
            const probe = probeIn(teamId, steps);
            return Option.isSome(found)
              ? Effect.succeed(found)
              : readList(probe, listId, "setup", (file) => ({
                  views: viewsOf(file).length,
                })).pipe(
                  Effect.map(
                    Option.map((file) => ({ probe, file, workspaceId }))
                  )
                );
          }
        );
        const { skipped, left } = yield* Option.match(session, {
          onNone: () =>
            Effect.succeed({
              skipped: notRun("no Slack session reads the list"),
              left: [],
            }),
          onSome: (found) => runSession(found, listId, steps),
        });
        return {
          appVersion,
          at,
          listId,
          session: Option.isSome(session),
          steps: yield* Ref.get(steps),
          notRun: skipped,
          left,
        };
      }).pipe(Effect.withSpan("SlackColumnChecks.run"))
    : Effect.fail(new ColumnChecksRefused({ listId }));
