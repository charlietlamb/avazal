import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { SlackOAuthCheck } from "@avazal/schema/api/chat/slack-column-checks";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { Effect, Schema } from "effect";
import {
  createColumnParams,
  LIST_COLUMN_CREATE,
  ListFileInfo,
  viewsOf,
} from "../../mapping/lists/list-columns";
import { toRichTextBlock } from "../../mapping/rich-text/to-rich-text-block";
import { Empty } from "../../schemas/responses";
import type { SlackMethod } from "../../transport/tiers";
import type { Params, SessionCall, WireError } from "../../transport/wire";

const COLUMN_TO_CREATE = "Col0AVAZCHK1";
const CELL_TEXT = "Avazal check";
const OAUTH_COLUMN_NAME = "Avazal check oauth";
const NO_ROWS = "no_rows";
const NO_VIEWS = "no_views";

const Rows = Schema.Struct({
  items: Schema.Array(Schema.Struct({ id: Schema.String })),
});

type Probe = Omit<SlackOAuthCheck, "check">;

const probe = (
  method: SlackMethod,
  params: Params,
  error: string | null
): Probe => ({
  method,
  args: Object.keys(params),
  ok: error === null,
  error,
});

const errorOf = (error: WireError) =>
  error._tag === "SlackApiError" ? error.error : error._tag;

const settle = (
  call: SessionCall<WireError>,
  method: SlackMethod,
  params: Params
) =>
  call(method, params, Empty).pipe(
    Effect.as(null),
    Effect.catchAll((error) => Effect.succeed(errorOf(error))),
    Effect.map((error) => probe(method, params, error))
  );

const firstOf = <A, I, B>(
  call: SessionCall<WireError>,
  method: SlackMethod,
  params: Params,
  schema: Schema.Schema<A, I>,
  pick: (read: A) => B | undefined,
  missing: string
) =>
  call(method, params, schema).pipe(
    Effect.mapError((error) => probe(method, params, errorOf(error))),
    Effect.flatMap(({ result }) =>
      Effect.fromNullable(pick(result)).pipe(
        Effect.mapError(() => probe(method, params, missing))
      )
    )
  );

const cellColumnCreate = (call: SessionCall<WireError>, listId: string) =>
  firstOf(
    call,
    "slackLists.items.list",
    { list_id: listId, limit: 1 },
    Rows,
    ({ items }) => items[0]?.id,
    NO_ROWS
  ).pipe(
    Effect.flatMap((rowId) =>
      settle(call, "slackLists.items.update", {
        list_id: listId,
        cells: JSON.stringify([
          {
            row_id: rowId,
            column_id_to_create: COLUMN_TO_CREATE,
            rich_text: [toRichTextBlock(plainRichText(CELL_TEXT))],
          },
        ]),
      })
    )
  );

const oauthColumnCreate = (call: SessionCall<WireError>, listId: string) =>
  firstOf(
    call,
    "files.info",
    { file: listId },
    ListFileInfo,
    ({ file }) => viewsOf(file)[0]?.id,
    NO_VIEWS
  ).pipe(
    Effect.flatMap((viewId) =>
      settle(
        call,
        LIST_COLUMN_CREATE,
        createColumnParams(listId, viewId, OAUTH_COLUMN_NAME, "text")
      )
    )
  );

const checked = <C extends SlackOAuthCheck["check"]>(
  check: C,
  outcome: Effect.Effect<Probe, Probe>
) => Effect.map(Effect.merge(outcome), (found) => ({ check, ...found }));

export const makeColumnChecks = (
  call: SessionCall<WireError>
): Required<Pick<ChatSession, "slackColumnChecks">> => ({
  slackColumnChecks: (listId) =>
    Effect.all([
      checked(4, cellColumnCreate(call, listId)),
      checked(6, oauthColumnCreate(call, listId)),
    ]).pipe(
      Effect.withSpan("SlackSession.slackColumnChecks"),
      Effect.annotateLogs({ listId })
    ),
});
