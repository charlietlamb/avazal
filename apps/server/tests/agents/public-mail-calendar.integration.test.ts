import { expect } from "bun:test";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { Effect, Ref } from "effect";
import { makePersonCalls } from "../../src/public/public-api";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { signUpAsOwner } from "../worker/worker-harness";

interface Seen {
  readonly body: string;
  readonly method: string;
  readonly url: string;
}

const FORWARD = {
  to: [],
  cc: [],
  bcc: [],
  subject: "Fwd: Launch",
  body: "---------- Forwarded message ---------",
};

const FORWARD_DRAFT = {
  ...FORWARD,
  id: "mcmp_forward",
  accountId: "acc_1",
  from: null,
  attachments: [],
  updatedAt: "2026-12-01T10:00:00.000Z",
};

const answer = (request: HttpServerRequest.HttpServerRequest) => {
  if (request.url.endsWith("/forward")) {
    return HttpServerResponse.unsafeJson(FORWARD);
  }
  if (request.method === "POST" && request.url.endsWith("/v1/mail/compose")) {
    return HttpServerResponse.unsafeJson(FORWARD_DRAFT, { status: 201 });
  }
  return HttpServerResponse.text("dashboard down", { status: 503 });
};

const recordingDashboard = (seen: Ref.Ref<readonly Seen[]>) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const body = yield* Effect.orDie(request.text);
    yield* Ref.update(seen, (list) => [
      ...list,
      { method: request.method, url: request.url, body },
    ]);
    return answer(request);
  });

const personAndCalls = (slug: string) =>
  Effect.gen(function* () {
    const { owner } = yield* signUpAsOwner(slug);
    const membership = yield* Membership;
    const member = yield* membership
      .lookup(
        UserId.make(owner.userId),
        OrganizationId.make(owner.organizationId)
      )
      .pipe(Effect.flatten, Effect.orDie);
    const seen = yield* Ref.make<readonly Seen[]>([]);
    const calls = yield* makePersonCalls(recordingDashboard(seen));
    return { calls, member, owner, seen };
  }).pipe(Effect.provide(MembershipLive));

const PREFERENCES = {
  timeZone: "Europe/London",
  workingHours: [{ day: "monday", start: 540, end: 1020 }],
  focusBlocks: [],
  meetingMinutes: 30,
  bufferMinutes: 10,
  minimumNoticeMinutes: 60,
};

const ROUTES: readonly (readonly [
  string,
  Readonly<Record<string, unknown>>,
  string,
  string,
])[] = [
  [
    "messages_update",
    { id: "mdrf_1", text: "Thanks!" },
    "PUT",
    "/v1/mail/drafts/mdrf_1",
  ],
  [
    "messages_delete",
    { id: "mdrf_1" },
    "POST",
    "/v1/mail/drafts/mdrf_1/discard",
  ],
  [
    "messages_update",
    { id: "mdrf_1", stale: false },
    "POST",
    "/v1/mail/drafts/mdrf_1/keep",
  ],
  ["messages_delete", { id: "mcmp_1" }, "DELETE", "/v1/mail/compose/mcmp_1"],
  [
    "messages_list",
    { state: "scheduled", source: "gmail" },
    "GET",
    "/v1/mail/outbox?status=scheduled",
  ],
  [
    "messages_delete",
    { id: "mout_1" },
    "POST",
    "/v1/mail/outbox/mout_1/cancel",
  ],
  [
    "messages_update",
    { id: "mout_1", sendAt: "2030-01-01T09:00:00.000Z" },
    "POST",
    "/v1/mail/outbox/mout_1/reschedule",
  ],
  [
    "messages_send",
    { id: "mout_1" },
    "POST",
    "/v1/mail/outbox/mout_1/send-now",
  ],
  [
    "files_delete",
    { id: "att_abc123" },
    "DELETE",
    "/v1/mail/attachments/att_abc123",
  ],
  ["accounts_list", { source: "gmail" }, "GET", "/v1/mail/mailboxes"],
  ["settings_get", {}, "GET", "/v1/mail/settings/ai"],
  [
    "settings_update",
    { drafting: { draftsEnabled: false, instructions: "Keep it short." } },
    "PUT",
    "/v1/mail/settings/ai",
  ],
  [
    "settings_update",
    { calendars: { shown: ["cal_1"] } },
    "PUT",
    "/v1/calendar/calendars/selection",
  ],
  [
    "settings_get",
    { timeZone: "Europe/London" },
    "GET",
    "/v1/scheduling/preferences?timeZone=Europe%2FLondon",
  ],
  [
    "settings_update",
    { availability: PREFERENCES },
    "PUT",
    "/v1/scheduling/preferences",
  ],
  [
    "events_find_time",
    {
      window: {
        start: "2030-01-07T00:00:00.000Z",
        end: "2030-01-08T00:00:00.000Z",
      },
      durationMinutes: 30,
    },
    "POST",
    "/v1/scheduling/suggest",
  ],
  [
    "events_get",
    { id: "mdrf_1" },
    "GET",
    "/v1/scheduling/meeting?draftId=mdrf_1",
  ],
  [
    "events_create",
    { draft: "mdrf_1", attendees: ["ada@example.com"] },
    "POST",
    "/v1/scheduling/confirm",
  ],
];

it.live(ChatApiHarness, 120_000)(
  "public mail and calendar operations",
  (it) => {
    it.effect("each operation reaches the dashboard route the app uses", () =>
      Effect.gen(function* () {
        const { calls, member, seen } = yield* personAndCalls("public-routes");
        for (const [tool, input, method, path] of ROUTES) {
          yield* Ref.set(seen, []);
          yield* Effect.either(calls.call(member, { tool, input }));
          const requests = yield* Ref.get(seen);
          expect({ tool, requests }).toEqual({
            tool,
            requests: expect.arrayContaining([
              expect.objectContaining({
                method,
                url: expect.stringContaining(path),
              }),
            ]),
          });
        }
      }).pipe(Effect.scoped)
    );

    it.effect(
      "messages_create with forward turns the forward prefill into a saved draft",
      () =>
        Effect.gen(function* () {
          const { calls, member, seen } =
            yield* personAndCalls("public-forward");
          const draft = yield* calls.call(member, {
            tool: "messages_create",
            input: { forward: "mmsg_1", draft: true },
          });
          expect(draft).toMatchObject({
            id: "mcmp_forward",
            provider: { subject: "Fwd: Launch" },
          });
          const [forward, create] = yield* Ref.get(seen);
          expect(forward).toMatchObject({
            method: "POST",
            url: expect.stringContaining("/v1/mail/messages/mmsg_1/forward"),
          });
          expect(JSON.parse(forward?.body ?? "{}")).toEqual({});
          expect(create?.method).toBe("POST");
          expect(JSON.parse(create?.body ?? "{}")).toMatchObject({
            subject: "Fwd: Launch",
          });
        }).pipe(Effect.scoped)
    );

    it.effect(
      "files_create stores the decoded file and returns the attachment to send",
      () =>
        Effect.gen(function* () {
          const { calls, member, seen } =
            yield* personAndCalls("public-upload");
          const attachment = yield* calls.call(member, {
            tool: "files_create",
            input: {
              filename: "notes.txt",
              contentType: "text/plain",
              data: Buffer.from("hello attachments").toString("base64"),
            },
          });
          expect(attachment).toMatchObject({
            id: expect.stringContaining("att_"),
            name: "notes.txt",
            contentType: "text/plain",
            size: 17,
          });
          expect(yield* Ref.get(seen)).toEqual([]);
        }).pipe(Effect.scoped)
    );
  }
);
