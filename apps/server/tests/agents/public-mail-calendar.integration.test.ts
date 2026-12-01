import { expect } from "bun:test";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { Effect, Either, Ref } from "effect";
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
    "threads_save_draft",
    { draftId: "mdrf_1", body: "Thanks!" },
    "PUT",
    "/v1/mail/drafts/mdrf_1",
  ],
  [
    "threads_discard_draft",
    { draftId: "mdrf_1" },
    "POST",
    "/v1/mail/drafts/mdrf_1/discard",
  ],
  [
    "threads_keep_draft",
    { draftId: "mdrf_1" },
    "POST",
    "/v1/mail/drafts/mdrf_1/keep",
  ],
  ["drafts_delete", { draftId: "mcmp_1" }, "DELETE", "/v1/mail/compose/mcmp_1"],
  ["outbox_list", {}, "GET", "/v1/mail/outbox?status=scheduled"],
  [
    "outbox_cancel",
    { outboxId: "mout_1" },
    "POST",
    "/v1/mail/outbox/mout_1/cancel",
  ],
  [
    "outbox_reschedule",
    { outboxId: "mout_1", sendAt: "2030-01-01T09:00:00.000Z" },
    "POST",
    "/v1/mail/outbox/mout_1/reschedule",
  ],
  [
    "outbox_send_now",
    { outboxId: "mout_1" },
    "POST",
    "/v1/mail/outbox/mout_1/send-now",
  ],
  [
    "attachments_delete",
    { key: "org/org_1/att_abc123" },
    "DELETE",
    "/v1/mail/attachments/att_abc123",
  ],
  ["mailboxes_list", {}, "GET", "/v1/mail/mailboxes"],
  [
    "mailboxes_senders",
    { accountId: "acc_1" },
    "GET",
    "/v1/mail/send-as?accountId=acc_1",
  ],
  ["drafting_get", {}, "GET", "/v1/mail/settings/ai"],
  [
    "drafting_update",
    { draftsEnabled: false, instructions: "Keep it short." },
    "PUT",
    "/v1/mail/settings/ai",
  ],
  [
    "calendars_select",
    { calendarIds: ["cal_1"] },
    "PUT",
    "/v1/calendar/calendars/selection",
  ],
  [
    "availability_get",
    { timeZone: "Europe/London" },
    "GET",
    "/v1/scheduling/preferences?timeZone=Europe%2FLondon",
  ],
  ["availability_update", PREFERENCES, "PUT", "/v1/scheduling/preferences"],
  [
    "availability_find",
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
    "meetings_get",
    { draftId: "mdrf_1" },
    "GET",
    "/v1/scheduling/meeting?draftId=mdrf_1",
  ],
  [
    "meetings_book",
    { draftId: "mdrf_1", attendees: ["ada@example.com"] },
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
          const result = yield* Effect.either(
            calls.call(member, { tool, input })
          );
          expect(Either.isLeft(result) && result.left.status).toBe(503);
          const [first] = yield* Ref.get(seen);
          expect({ tool, method: first?.method, url: first?.url }).toEqual({
            tool,
            method,
            url: expect.stringContaining(path),
          });
        }
      }).pipe(Effect.scoped)
    );

    it.effect(
      "threads_forward turns the forward prefill into a saved draft",
      () =>
        Effect.gen(function* () {
          const { calls, member, seen } =
            yield* personAndCalls("public-forward");
          const draft = yield* calls.call(member, {
            tool: "threads_forward",
            input: { messageId: "msg_1", timeZone: "Europe/London" },
          });
          expect(draft).toMatchObject({
            id: "mcmp_forward",
            subject: "Fwd: Launch",
          });
          const [forward, create] = yield* Ref.get(seen);
          expect(forward).toMatchObject({
            method: "POST",
            url: expect.stringContaining("/v1/mail/messages/msg_1/forward"),
          });
          expect(JSON.parse(forward?.body ?? "{}")).toEqual({
            timeZone: "Europe/London",
          });
          expect(create?.method).toBe("POST");
          expect(JSON.parse(create?.body ?? "{}")).toMatchObject({
            subject: "Fwd: Launch",
          });
        }).pipe(Effect.scoped)
    );

    it.effect(
      "attachments_upload stores the decoded file and returns the attachment to send",
      () =>
        Effect.gen(function* () {
          const { calls, member, owner, seen } =
            yield* personAndCalls("public-upload");
          const attachment = yield* calls.call(member, {
            tool: "attachments_upload",
            input: {
              filename: "notes.txt",
              contentType: "text/plain",
              data: Buffer.from("hello attachments").toString("base64"),
            },
          });
          expect(attachment).toMatchObject({
            key: expect.stringMatching(
              new RegExp(`^org/${owner.organizationId}/att_`)
            ),
            filename: "notes.txt",
            contentType: "text/plain",
            size: 17,
          });
          expect(yield* Ref.get(seen)).toEqual([]);
        }).pipe(Effect.scoped)
    );
  }
);
