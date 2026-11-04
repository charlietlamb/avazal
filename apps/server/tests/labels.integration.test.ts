import { expect } from "bun:test";
import { GmailFake } from "@avazal/gmail-fake";
import { NotifyMailbox } from "@avazal/mail/notify-mailbox";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect, Layer } from "effect";
import { makePushVerifier, PushVerifier } from "../src/adapters/push-verifier";
import { makeFetch } from "../src/app";
import {
  accountState,
  connectWithSession,
  events,
  WorkerHarness,
} from "./worker-harness";

const API = "http://127.0.0.1:3003";
const LABEL_ID = /^slbl_/;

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

it.live(Harness, 60_000)("labels api", (it) => {
  it.effect(
    "manages labels, applies one to a thread, and filters the inbox by it",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const fetch = yield* makeFetch;
        const { accountId, session } = yield* connectWithSession("labels");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const delivered = yield* fake.deliver({
          from: "Meera <meera@angel.example>",
          subject: "Intro: Marcus",
          text: "Meet Marcus.",
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: delivered.historyId + 1,
        });
        yield* eventually(events(accountId), (rows) =>
          rows.some((row) => row.type === "message.synced")
        );
        const call = (path: string, init: RequestInit = {}) =>
          Effect.promise(async () => {
            const response = await fetch(
              new Request(`${API}${path}`, {
                ...init,
                headers: {
                  cookie: session.jar.header(),
                  "content-type": "application/json",
                },
              })
            );
            const text = await response.text();
            return {
              status: response.status,
              body: text === "" ? undefined : JSON.parse(text),
            };
          });
        const hiring = {
          name: "  Hiring ",
          description: "Candidates and recruiters.",
          color: "teal",
        };

        const seeded = yield* call("/v1/mail/labels");
        const created = yield* call("/v1/mail/labels", {
          method: "POST",
          body: JSON.stringify(hiring),
        });
        const duplicate = yield* call("/v1/mail/labels", {
          method: "POST",
          body: JSON.stringify({ ...hiring, name: "HIRING" }),
        });
        const preview = yield* call("/v1/mail/labels/preview", {
          method: "POST",
          body: JSON.stringify(hiring),
        });
        const threadId = (yield* call("/v1/mail/threads?tab=other")).body
          .threads[0].id as string;
        const applied = yield* call(
          `/v1/mail/threads/${threadId}/labels/${created.body.id}`,
          { method: "PUT", body: JSON.stringify({ apply: true }) }
        );
        const view = yield* call(
          `/v1/mail/threads?tab=updates&label=${created.body.id}`
        );
        const detail = yield* call(`/v1/mail/threads/${threadId}`);
        const renamed = yield* call(`/v1/mail/labels/${created.body.id}`, {
          method: "PUT",
          body: JSON.stringify({ ...hiring, name: "Recruiting" }),
        });
        const cleared = yield* call(
          `/v1/mail/threads/${threadId}/labels/${created.body.id}`,
          { method: "PUT", body: JSON.stringify({ apply: null }) }
        );
        const removed = yield* call(`/v1/mail/labels/${created.body.id}`, {
          method: "DELETE",
        });
        const removedAgain = yield* call(`/v1/mail/labels/${created.body.id}`, {
          method: "DELETE",
        });
        const afterRemove = yield* call("/v1/mail/threads?tab=other");

        expect(seeded.body.map(({ name }: { name: string }) => name)).toEqual([
          "Investors",
          "Customers",
          "Intros",
        ]);
        expect(created.status).toBe(201);
        expect(created.body).toEqual({
          id: expect.stringMatching(LABEL_ID),
          name: "Hiring",
          description: "Candidates and recruiters.",
          color: "teal",
        });
        expect(duplicate).toEqual({
          status: 409,
          body: { _tag: "LabelNameTaken" },
        });
        expect(preview.body).toEqual({ scanned: 1, matches: [] });
        expect(applied.status).toBe(204);
        expect(
          view.body.threads.map(
            ({ subject, labels }: { subject: string; labels: string[] }) => ({
              subject,
              labels,
            })
          )
        ).toEqual([{ subject: "Intro: Marcus", labels: [created.body.id] }]);
        expect(view.body.labelCounts[created.body.id]).toBe(1);
        expect(renamed.body.name).toBe("Recruiting");
        expect(detail.body.sender.labelOverrides).toEqual([
          { labelId: created.body.id, mode: "always" },
        ]);
        expect(cleared.status).toBe(204);
        expect(removed.status).toBe(204);
        expect(removedAgain.status).toBe(404);
        expect(afterRemove.body.threads[0].labels).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
