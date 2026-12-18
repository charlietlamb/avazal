import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Clock, Duration, Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import {
  accountState,
  connectWithCalendar,
  events,
  signUpWithSession,
} from "../worker/worker-harness";
import {
  connectMcp,
  findItemId,
  listToolNames,
  mintKey,
  readTool,
  toolText,
  workspaceMcpOrigin,
} from "./workspace-mcp-client";

const SCOPES = ["messages:read", "events:read"] as const;
const SUBJECT = "MCP fixture email";
const MAIL_TEXT = "Received through the local Gmail fake.";
const EVENT_TITLE = "MCP fixture meeting";
const EVENT_DESCRIPTION = "Calendar fixture details.";

const seedGoogle = Effect.gen(function* () {
  const gmail = yield* GmailFake;
  const now = yield* Clock.currentTimeMillis;
  const start = new Date(
    now + Duration.toMillis(Duration.days(1))
  ).toISOString();
  const end = new Date(
    now + Duration.toMillis(Duration.hours(25))
  ).toISOString();
  yield* gmail.calendar.addEvent(gmail.emailAddress, {
    summary: EVENT_TITLE,
    description: EVENT_DESCRIPTION,
    start: { dateTime: start },
    end: { dateTime: end },
  });
  yield* gmail.deliver({
    from: "MCP Fixture <mcp-fixture@example.test>",
    subject: SUBJECT,
    text: MAIL_TEXT,
  });

  const { accountId, session } = yield* connectWithCalendar("mcp-google");
  yield* eventually(
    accountState(accountId),
    (state) => state?.status === "Live"
  );
  yield* eventually(events(accountId), (rows) =>
    rows.some((row) => row.type === "mailbox.imported")
  );
  return {
    call: yield* apiClient(session),
    window: {
      from: new Date(now).toISOString(),
      to: end,
      source: "google-calendar",
    },
  };
});

it.live(ApiHarness, 60_000)(
  "workspace MCP mail and calendar over HTTP",
  (it) => {
    it.effect(
      "lists and reads mail and calendar data only for its tenant",
      () =>
        Effect.gen(function* () {
          const { call, window } = yield* seedGoogle;
          const origin = yield* workspaceMcpOrigin;
          const secret = yield* mintKey(call, ...SCOPES);
          const workflow = yield* connectMcp(origin, secret);
          const operations = yield* connectMcp(origin, secret, "operations");
          expect(yield* listToolNames(operations)).toContain(
            "conversations_get"
          );
          const other = yield* apiClient(
            yield* signUpWithSession("mcp-google-unrelated")
          );
          const outsider = yield* connectMcp(
            origin,
            yield* mintKey(other, ...SCOPES),
            "operations"
          );
          const inbox = { source: "gmail" };

          const threads = yield* readTool(workflow, "search", {
            type: "conversation",
            ...inbox,
          });
          const thread = findItemId(threads, SUBJECT);
          const email = yield* readTool(workflow, "read", {
            type: "conversation",
            id: thread,
          });
          expect(email).toMatchObject({
            conversation: {
              id: thread,
              title: SUBJECT,
              kind: "email",
              source: "gmail",
            },
            messages: [
              expect.objectContaining({ markdown: MAIL_TEXT, source: "gmail" }),
            ],
          });
          expect(
            yield* readTool(operations, "conversations_get", { id: thread })
          ).toEqual(email);

          const meetings = yield* readTool(workflow, "search", {
            type: "event",
            ...window,
          });
          const event = findItemId(meetings, EVENT_TITLE);
          expect(
            yield* readTool(workflow, "read", { type: "event", id: event })
          ).toMatchObject({
            id: event,
            source: "google-calendar",
            title: EVENT_TITLE,
            description: EVENT_DESCRIPTION,
          });

          expect(
            yield* readTool(outsider, "conversations_list", inbox)
          ).toMatchObject({ items: [] });
          expect(
            yield* readTool(outsider, "events_list", window)
          ).toMatchObject({ items: [] });
          for (const [name, id] of [
            ["conversations_get", thread],
            ["events_get", event],
          ] as const) {
            const denied = yield* toolText(outsider, name, { id });
            expect(denied.isError, name).toBe(true);
            expect(denied.text, name).toContain("404");
          }
        }).pipe(Effect.scoped)
    );
  }
);
