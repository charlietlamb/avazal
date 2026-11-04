import { expect } from "bun:test";
import { CalendarSync } from "@avazal/calendar/calendar-sync";
import { GmailFake } from "@avazal/gmail-fake";
import { NotifyMailbox } from "@avazal/mail/notify-mailbox";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { gmailMessageUrl } from "@avazal/schema/refs/parsers/gmail";
import { googleEventUrl } from "@avazal/schema/refs/parsers/google-calendar";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect, Layer } from "effect";
import { makePushVerifier, PushVerifier } from "../src/adapters/push-verifier";
import { apiClient } from "./api-client";
import {
  accountState,
  connectWithSession,
  events,
  signUpWithSession,
  WorkerHarness,
} from "./worker-harness";

const Harness = WorkerHarness.pipe(
  Layer.provideMerge(
    Layer.succeed(
      PushVerifier,
      makePushVerifier({
        jwksUrl: "http://127.0.0.1:9/certs",
        audience: "unused",
        serviceAccount: "unused",
      })
    )
  )
);

const MESSAGE_ID = "<pricing-1@example.com>";

interface Summary {
  readonly _tag: string;
  readonly id: string;
  readonly title: string;
  readonly url: string;
}

it.live(Harness, 90_000)("refs api", (it) => {
  it.effect(
    "resolves provider and Avazal links to the viewer's own objects and nothing for anyone else",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const { accountId, session } = yield* connectWithSession("refs");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const delivered = yield* fake.deliver({
          from: "Ada <ada@example.com>",
          subject: "Pricing",
          text: "Numbers attached",
          messageId: MESSAGE_ID,
        });
        yield* (yield* NotifyMailbox).notify({
          emailAddress: fake.emailAddress,
          historyId: delivered.historyId + 1,
        });
        yield* eventually(events(accountId), (rows) =>
          rows.some((row) => row.type === "message.synced")
        );
        const event = yield* fake.calendar.addEvent(fake.emailAddress, {
          summary: "Pricing review",
          start: { dateTime: "2026-11-05T16:00:00Z" },
          end: { dateTime: "2026-11-05T16:30:00Z" },
        });
        yield* (yield* CalendarSync).backfill(accountId);

        const call = yield* apiClient(session);
        const resolve = (urls: readonly string[]) =>
          call("/v1/refs/resolve", {
            method: "POST",
            body: JSON.stringify({ urls }),
          });
        const mailUrl = gmailMessageUrl(MESSAGE_ID);
        const eventUrl = googleEventUrl(event.id, fake.emailAddress);
        const first = yield* resolve([
          mailUrl,
          eventUrl,
          "https://example.com/unrelated",
          "https://mail.google.com/mail/u/0/#search/rfc822msgid%3Amissing%40x",
        ]);
        expect(first.status).toBe(200);
        const found = Object.values(first.body as Record<string, Summary>);
        expect(found.map(({ _tag, title }) => [_tag, title]).sort()).toEqual([
          ["CalendarEvent", "Pricing review"],
          ["MailThread", "Pricing"],
        ]);
        const thread = found.find(({ _tag }) => _tag === "MailThread");
        const calendarEvent = found.find(
          ({ _tag }) => _tag === "CalendarEvent"
        );
        expect(thread?.url).toBe(mailUrl);
        expect(calendarEvent?.url).toBe(eventUrl);

        const byId = yield* resolve([
          objectUrl(thread?.id as "mthr_x"),
          objectUrl(calendarEvent?.id as "cevt_x"),
        ]);
        expect(
          Object.values(byId.body as Record<string, Summary>)
            .map(({ id }) => id)
            .sort()
        ).toEqual([String(calendarEvent?.id), String(thread?.id)].sort());

        const stranger = yield* apiClient(
          yield* signUpWithSession("refs-stranger")
        );
        const leaked = yield* stranger("/v1/refs/resolve", {
          method: "POST",
          body: JSON.stringify({
            urls: [mailUrl, eventUrl, objectUrl(thread?.id as "mthr_x")],
          }),
        });
        expect(leaked.body).toEqual({});

        const searched = yield* call("/v1/refs/search?q=pric");
        expect(searched.status).toBe(200);
        expect(
          (searched.body as Summary[]).map(({ _tag, title }) => [_tag, title])
        ).toEqual([
          ["MailThread", "Pricing"],
          ["CalendarEvent", "Pricing review"],
        ]);
        expect(
          (yield* call("/v1/refs/search?q=nothing%20like%20this")).body
        ).toEqual([]);
        expect((yield* stranger("/v1/refs/search?q=pric")).body).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
