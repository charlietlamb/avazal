import { expect } from "bun:test";
import { ChatProviders } from "@avazal/chat/ports/chat-provider";
import type { TaskContent } from "@avazal/chat/ports/chat-provider-types";
import { Database } from "@avazal/db/client";
import { chatWorkspace } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import {
  type ChatAccountId,
  ExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Duration, Effect, Layer, Redacted } from "effect";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { CanvasChanges } from "../../src/services/surfaces/canvas-changes";
import { FetchKey } from "../../src/services/surfaces/fetch-key";
import { makeFreshReads } from "../../src/services/surfaces/fresh-reads";
import { ListReads } from "../../src/services/surfaces/list-reads";
import type { WriteError } from "../../src/services/writes/write-context";
import { connect, drainJobs, harness } from "../harness";

const { alice, bob } = DEFAULT_WORKSPACE;

const OPENS = 3;
const CHANGES = 4;

const Surfaces = Layer.effect(
  CanvasChanges,
  Effect.map(ListReads, (reads) => ({
    changed: ({ fileId, editorId }) => reads.changed(fileId, editorId),
  }))
).pipe(
  Layer.provideMerge(
    Layer.scoped(
      ListReads,
      makeFreshReads<TaskContent, WriteError>(Duration.seconds(30))
    )
  )
);

const listCalls = Effect.map(
  Effect.flatMap(SlackFake, (fake) => fake.requests()),
  (requests) =>
    requests.filter((request) => request.method === "slackLists.items.list")
      .length
);

it.live(harness(true, {}, undefined, Surfaces), 60_000)(
  "list read budget",
  (it) => {
    it.effect(
      "a change is read from Slack once and the opens after it reuse that read",
      () =>
        Effect.gen(function* () {
          const { organizationId, accountId } = yield* connect(
            "list_budget",
            alice
          );
          yield* drainJobs();
          const db = yield* Database;
          const [workspace] = yield* Effect.promise(() =>
            db
              .select({ id: chatWorkspace.id })
              .from(chatWorkspace)
              .where(eq(chatWorkspace.organizationId, organizationId))
          );
          const workspaceId = toWorkspaceId(workspace?.id);
          const fake = yield* SlackFake;
          const list = yield* fake.surfaces.addList({
            title: "Launch",
            user: alice,
            schema: [
              {
                id: "Col0",
                key: "name",
                type: "text",
                is_primary_column: true,
              },
              { id: "Col2", key: "todo_assignee", type: "todo_assignee" },
            ],
            items: [{ fields: { Col0: { text: "Ship it" } } }],
          });
          const fileId = ExternalId.make(list.id);
          const [rowId = ""] = list.itemIds;
          const token = yield* fake.grantToken(alice, ["lists:write"]);
          const slack = yield* (yield* ChatProviders).forProvider(
            SLACK_PROVIDER_ID
          );
          const reads = yield* ListReads;
          const open = reads.read(
            new FetchKey(
              accountId as ChatAccountId,
              fileId,
              Effect.orDie(slack.session(Redacted.make(token)).tasks(fileId))
            ),
            true
          );
          const fetchFile = (yield* ChatIngest).followUps(workspaceId, [
            { _tag: "FetchFile", fileId, editorId: ExternalId.make(alice) },
          ]);
          yield* fetchFile;

          const before = yield* listCalls;
          for (let change = 0; change < CHANGES; change += 1) {
            const assignee = change % 2 === 0 ? bob : alice;
            yield* Effect.promise(() =>
              fetch(`${fake.apiUrl}/slackLists.items.update`, {
                method: "POST",
                headers: { authorization: `Bearer ${token}` },
                body: new URLSearchParams({
                  list_id: list.id,
                  cells: JSON.stringify([
                    { row_id: rowId, column_id: "Col2", user: [assignee] },
                  ]),
                }),
              })
            );
            yield* fetchFile;
            for (let index = 0; index < OPENS; index += 1) {
              const content = yield* open;
              expect(content.tasks[0]?.values.Col2).toMatchObject({
                ids: [assignee],
              });
            }
          }
          const used = (yield* listCalls) - before;
          console.log(
            `${CHANGES} changes x ${OPENS} opens: ${used} slackLists.items.list calls`
          );
          expect(used).toBe(CHANGES * 2);
        })
    );
  }
);
