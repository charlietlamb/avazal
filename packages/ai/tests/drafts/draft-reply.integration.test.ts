import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { ReadyMessagesNoop } from "@avazal/mail/ports/ready-messages";
import { DraftId } from "@avazal/schema/mail/ai";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ReplySender } from "../../src/services/compose/send-reply";
import { DraftTrigger } from "../../src/services/drafts/draft-trigger";
import { Drafts } from "../../src/services/drafts/drafts";
import { Inbox } from "../../src/services/inbox";
import { deliver, eventsOf } from "../mail-seed";
import { drainAiJobs } from "../pipeline/ai-jobs";
import {
  deliverScheduled,
  model,
  pipelineHarness,
  READY_DRAFT,
} from "../pipeline/pipeline-harness";
import {
  classifyAndDraft,
  classifyMessage,
  contextDraftOf,
  deliverReply,
  draftOf,
  draftRowCount,
  runDraftJobs,
  seedKnownThread,
  suggestedRecipientsOf,
} from "./draft-seed";

const draftReadyCount = (accountId: Parameters<typeof eventsOf>[0]) =>
  Effect.map(
    eventsOf(accountId),
    (rows) => rows.filter((row) => row.type === "draft.ready").length
  );

const fresh = Effect.gen(function* () {
  model.reset();
  yield* drainAiJobs;
});

const draftIdOf = (draft: { readonly id: DraftId } | undefined) =>
  draft?.id ?? DraftId.make("mdrf_missing");

it.live(pipelineHarness(ReadyMessagesNoop), 90_000)("DraftReply", (it) => {
  it.effect(
    "drafts a Ready reply in the owner's voice and appends draft.ready",
    () =>
      Effect.gen(function* () {
        yield* fresh;
        const seeded = yield* seedKnownThread("ready", {
          signature: "Olive Owner<br>Acme",
        });

        const { jobs, results } = yield* classifyAndDraft(
          seeded.accountId,
          "mmsg_ready-m1"
        );
        const detail = yield* (yield* Inbox).thread(
          seeded.session,
          seeded.threadId
        );
        const [prompt] = model.prompts();

        expect(jobs.map((job) => job._tag)).toEqual(["Draft"]);
        expect(results).toEqual(["ready"]);
        expect(detail?.thread.draft?.status).toBe("Ready");
        expect(detail?.thread.draft?.gaps).toBe(1);
        expect(detail?.draft?.status).toEqual({
          _tag: "Ready",
          draft: READY_DRAFT,
        });
        expect(detail?.draft?.editedBody).toBe(null);
        expect(detail?.draft?.signature).toBe("Olive Owner\nAcme");
        expect(detail?.draft?.recipients).toEqual({
          to: ["Maya Chen <maya@fund.example>", "Sam <sam@acme.test>"],
          cc: ["Jo <jo@fund.example>"],
        });
        expect(detail?.draft).toEqual(yield* contextDraftOf(seeded));
        expect(prompt?.user).toContain(
          '<example to="this sender">\nHappy to help, Maya. Talk Thursday.\n</example>'
        );
        expect(prompt?.user).toContain(
          "<instructions>\nSign off as Olive.\n</instructions>"
        );
        expect(yield* draftReadyCount(seeded.accountId)).toBe(1);
      })
  );

  it.effect("regenerates an untouched draft when a newer message arrives", () =>
    Effect.gen(function* () {
      yield* fresh;
      const seeded = yield* seedKnownThread("regen");
      yield* classifyAndDraft(seeded.accountId, "mmsg_regen-m1");
      model.script({
        _tag: "Object",
        value: { body: "Signed, sending it now.", gaps: [] },
      });

      yield* deliverReply(seeded, "regen-m2", "Any update on the signature?");
      const { results } = yield* classifyAndDraft(
        seeded.accountId,
        "mmsg_regen-m2"
      );
      const draft = yield* draftOf(seeded);

      expect(results).toEqual(["ready"]);
      expect(draft?.messageId).toBe("mmsg_regen-m2");
      expect(draft?.status).toEqual({
        _tag: "Ready",
        draft: { body: "Signed, sending it now.", gaps: [] },
      });
      expect(yield* draftRowCount(seeded.threadId)).toBe(1);
      expect(yield* draftReadyCount(seeded.accountId)).toBe(2);
    })
  );

  it.effect(
    "marks an edited draft Stale on a newer message, and Keep restores it with the edits",
    () =>
      Effect.gen(function* () {
        yield* fresh;
        const seeded = yield* seedKnownThread("stale");
        yield* classifyAndDraft(seeded.accountId, "mmsg_stale-m1");
        const drafts = yield* Drafts;
        const id = draftIdOf(yield* draftOf(seeded));
        yield* drafts.edit(seeded.session, id, { body: "My own words." });

        const newer = yield* deliverReply(
          seeded,
          "stale-m2",
          "Also, can we talk?"
        );
        const { jobs } = yield* classifyAndDraft(seeded.accountId, newer);
        const stale = yield* draftOf(seeded);
        yield* drafts.keep(seeded.session, id);
        const kept = yield* draftOf(seeded);

        expect(jobs).toEqual([]);
        expect(stale?.status._tag).toBe("Stale");
        expect(
          stale?.status._tag === "Stale" ? stale.status.before.messageId : null
        ).toBe("mmsg_stale-m2");
        expect(
          stale?.status._tag === "Stale" ? stale.status.before.from : null
        ).toBe("Maya Chen");
        expect(kept?.status).toEqual({ _tag: "Ready", draft: READY_DRAFT });
        expect(kept?.messageId).toBe("mmsg_stale-m2");
        expect(kept?.editedBody).toBe("My own words.");
      })
  );

  it.effect(
    "stores Failed after a failed check and a failed retry, without draft.ready",
    () =>
      Effect.gen(function* () {
        yield* fresh;
        const seeded = yield* seedKnownThread("failed");
        const invented = {
          _tag: "Object" as const,
          value: { body: "Signed at 11:45.", gaps: [] },
        };
        model.script(invented, invented);

        const { results } = yield* classifyAndDraft(
          seeded.accountId,
          "mmsg_failed-m1"
        );
        const prompts = model.prompts();

        expect(results).toEqual(["failed"]);
        expect((yield* draftOf(seeded))?.status).toEqual({
          _tag: "Failed",
          reason: "check:unknown_number",
        });
        expect(prompts.length).toBe(2);
        expect(
          prompts[1]?.user.endsWith(
            "<rejected>\nYour previous draft was rejected because it contained a number, date, time or amount that is not in the thread or the instructions. Use a gap instead. Write a new draft that follows every rule.\n</rejected>"
          )
        ).toBe(true);
        expect(yield* draftReadyCount(seeded.accountId)).toBe(0);
      })
  );

  it.effect("retries once after a decode failure and stores Ready", () =>
    Effect.gen(function* () {
      yield* fresh;
      const seeded = yield* seedKnownThread("decode");
      model.script({
        _tag: "Object",
        value: { body: "At {{gap:1}}.", gaps: [] },
      });

      const { results } = yield* classifyAndDraft(
        seeded.accountId,
        "mmsg_decode-m1"
      );

      expect(results).toEqual(["ready"]);
      expect(model.prompts().length).toBe(2);
      expect((yield* draftOf(seeded))?.status).toEqual({
        _tag: "Ready",
        draft: READY_DRAFT,
      });
    })
  );

  it.effect(
    "duplicate Draft jobs, even concurrent, leave one draft and one draft.ready",
    () =>
      Effect.gen(function* () {
        yield* fresh;
        const seeded = yield* seedKnownThread("dupe");
        yield* classifyMessage(seeded.accountId, "mmsg_dupe-m1");
        const [job] = yield* drainAiJobs;
        const jobs = job === undefined ? [] : [job, job];

        const concurrent = yield* Effect.all(
          jobs.map((each) => runDraftJobs([each])),
          { concurrency: 2 }
        );
        const again = yield* runDraftJobs(jobs.slice(0, 1));

        const outcomes = concurrent.flat();
        expect(outcomes.filter((outcome) => outcome === "ready")).toEqual([
          "ready",
        ]);
        expect(
          outcomes.every((outcome) =>
            ["ready", "unchanged", "skipped"].includes(outcome)
          )
        ).toBe(true);
        expect(again).toEqual(["skipped"]);
        expect(yield* draftRowCount(seeded.threadId)).toBe(1);
        expect(yield* draftReadyCount(seeded.accountId)).toBe(1);
      })
  );

  it.effect(
    "sends an unedited reply with gaps filled, recipients from code, threading headers and the signature, as Sent { edited: false }",
    () =>
      Effect.gen(function* () {
        yield* fresh;
        const fake = yield* GmailFake;
        const seeded = yield* seedKnownThread("sent", {
          signature: "<div>Olive Owner</div><div>Acme</div>",
        });
        yield* classifyAndDraft(seeded.accountId, "mmsg_sent-m1");

        yield* (yield* ReplySender).reply(seeded.session, seeded.threadId, {
          draftId: draftIdOf(yield* draftOf(seeded)),
          recipients: yield* suggestedRecipientsOf(seeded),
          body: "Yes, I can sign it by Friday.  I will send it back at noon.",
          gapValues: { "1": "noon" },
        });
        yield* deliverScheduled(seeded.session);
        const sent = (yield* fake.sent()).at(-1);

        expect((yield* draftOf(seeded))?.status).toEqual({
          _tag: "Sent",
          edited: false,
        });
        expect({
          to: sent?.to,
          cc: sent?.cc,
          subject: sent?.subject,
          threadId: sent?.threadId,
          headers: sent?.headers,
          text: sent?.text,
        }).toEqual({
          to: "Maya Chen <maya@fund.example>, Sam <sam@acme.test>",
          cc: "Jo <jo@fund.example>",
          subject: "Re: Term sheet",
          threadId: "sent-thread",
          headers: {
            "In-Reply-To": "<sent-m1@fund.example>",
            References: "<sent-m1@fund.example>",
          },
          text: "Yes, I can sign it by Friday.  I will send it back at noon.\n\n-- \nOlive Owner\nAcme",
        });
      })
  );

  it.effect(
    "replies from the alias the latest message was sent to, with its signature, and keeps every alias out of reply-all",
    () =>
      Effect.gen(function* () {
        yield* fresh;
        const fake = yield* GmailFake;
        yield* fake.setAliases([
          {
            sendAsEmail: "sales@acme.test",
            displayName: "Acme Sales",
            signature: "<div>Acme Sales desk</div>",
            verificationStatus: "accepted",
          },
          {
            sendAsEmail: "olive@home.example",
            verificationStatus: "accepted",
          },
        ]);
        yield* Effect.addFinalizer(() => fake.setAliases([]));
        const seeded = yield* seedKnownThread("alias", {
          signature: "<div>Olive Owner</div>",
        });
        yield* deliver(seeded.accountId, {
          id: "alias-m2",
          threadId: "alias-thread",
          from: "Maya Chen <maya@fund.example>",
          to: "Acme Sales <sales@acme.test>, Olive <owner@example.com>, Sam <sam@acme.test>",
          cc: "olive@home.example, Jo <jo@fund.example>",
          headers: { "message-id": "<alias-m2@fund.example>" },
          subject: "Re: Term sheet",
          text: "Can sales send the term sheet by Friday? When will it arrive?",
          minutesAgo: 5,
        });
        yield* classifyAndDraft(seeded.accountId, "mmsg_alias-m2");

        yield* (yield* ReplySender).reply(seeded.session, seeded.threadId, {
          draftId: draftIdOf(yield* draftOf(seeded)),
          recipients: yield* suggestedRecipientsOf(seeded),
          body: "Yes, by Friday.",
          gapValues: {},
        });
        yield* deliverScheduled(seeded.session);
        const sent = (yield* fake.sent()).at(-1);

        expect({
          from: sent?.from,
          to: sent?.to,
          cc: sent?.cc,
          text: sent?.text,
        }).toEqual({
          from: "Acme Sales <sales@acme.test>",
          to: "Maya Chen <maya@fund.example>, Sam <sam@acme.test>",
          cc: "Jo <jo@fund.example>",
          text: "Yes, by Friday.\n\n-- \nAcme Sales desk",
        });
        expect(
          (sent?.raw.split("\r\n\r\n")[0] ?? "")
            .split("\r\n")
            .filter((line) =>
              ["From:", "To:", "Cc:", "Bcc:", "Subject:", "In-Reply-To:"].some(
                (name) => line.startsWith(name)
              )
            )
        ).toEqual([
          "From: Acme Sales <sales@acme.test>",
          "To: Maya Chen <maya@fund.example>, Sam <sam@acme.test>",
          "Cc: Jo <jo@fund.example>",
          "Subject: Re: Term sheet",
          "In-Reply-To: <alias-m2@fund.example>",
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "records Sent { edited: true } when the sent body differs from the filled draft",
    () =>
      Effect.gen(function* () {
        yield* fresh;
        const seeded = yield* seedKnownThread("edited");
        yield* classifyAndDraft(seeded.accountId, "mmsg_edited-m1");

        yield* (yield* ReplySender).reply(seeded.session, seeded.threadId, {
          draftId: draftIdOf(yield* draftOf(seeded)),
          recipients: yield* suggestedRecipientsOf(seeded),
          body: "Signed already, attached.",
          gapValues: { "1": "noon" },
        });
        yield* deliverScheduled(seeded.session);

        expect((yield* draftOf(seeded))?.status).toEqual({
          _tag: "Sent",
          edited: true,
        });
      })
  );

  it.effect("refuses to send while a gap token is unfilled", () =>
    Effect.gen(function* () {
      yield* fresh;
      const seeded = yield* seedKnownThread("gaps");
      yield* classifyAndDraft(seeded.accountId, "mmsg_gaps-m1");

      const failure = yield* Effect.flip(
        (yield* ReplySender).reply(seeded.session, seeded.threadId, {
          draftId: draftIdOf(yield* draftOf(seeded)),
          recipients: yield* suggestedRecipientsOf(seeded),
          body: READY_DRAFT.body,
          gapValues: {},
        })
      );

      expect(failure).toMatchObject({ _tag: "GapsUnfilled", gaps: 1 });
      expect((yield* draftOf(seeded))?.status._tag).toBe("Ready");
    })
  );

  it.effect("Discard stores Discarded and drops the row summary", () =>
    Effect.gen(function* () {
      yield* fresh;
      const seeded = yield* seedKnownThread("discard");
      yield* classifyAndDraft(seeded.accountId, "mmsg_discard-m1");

      yield* (yield* Drafts).discard(
        seeded.session,
        draftIdOf(yield* draftOf(seeded))
      );
      const detail = yield* (yield* Inbox).thread(
        seeded.session,
        seeded.threadId
      );

      expect(detail?.draft?.status).toEqual({ _tag: "Discarded" });
      expect(detail?.thread.draft).toBe(undefined);
    })
  );

  it.effect(
    "drafts nothing automatically while drafts are disabled, but an explicit request still drafts",
    () =>
      Effect.gen(function* () {
        yield* fresh;
        const seeded = yield* seedKnownThread("disabled", {
          draftsEnabled: false,
        });

        const automatic = yield* classifyAndDraft(
          seeded.accountId,
          "mmsg_disabled-m1"
        );
        const before = yield* draftOf(seeded);
        const found = yield* (yield* DraftTrigger).request(
          seeded.session,
          seeded.threadId
        );
        const requestedJobs = yield* drainAiJobs;
        const requested = yield* runDraftJobs(requestedJobs);

        expect(automatic.jobs).toEqual([]);
        expect(before).toBe(undefined);
        expect(found).toBe(true);
        expect(requested).toEqual(["ready"]);
        expect((yield* draftOf(seeded))?.status._tag).toBe("Ready");
      })
  );
});
