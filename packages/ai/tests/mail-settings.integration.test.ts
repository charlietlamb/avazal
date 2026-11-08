import { expect } from "bun:test";
import type { MailJob } from "@avazal/mail/domain/jobs";
import { MailAccountsLive } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import { grantsOf } from "@avazal/schema/mail/sending/deliverability";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Ref } from "effect";
import { AiStore } from "../src/repositories/ai-store";
import { MailSettings, MailSettingsLive } from "../src/services/mail-settings";
import { LabelHarness } from "./labels/label-harness";
import { seedAccount } from "./mail-seed";

class EnqueuedJobs extends Effect.Service<EnqueuedJobs>()("EnqueuedJobs", {
  effect: Ref.make<readonly MailJob[]>([]),
}) {}

const RecordedMailJobs = Layer.effect(
  MailJobs,
  Effect.map(EnqueuedJobs, (enqueued) =>
    MailJobs.of({
      enqueue: (job) => Ref.update(enqueued, (jobs) => [...jobs, job]),
    })
  )
);

const Harness = Layer.provideMerge(
  MailSettingsLive,
  Layer.merge(RecordedMailJobs, MailAccountsLive).pipe(
    Layer.provideMerge(Layer.merge(LabelHarness, EnqueuedJobs.Default))
  )
);

it.live(Harness, 60_000)("MailSettings", (it) => {
  it.effect("lists the owner's mailboxes and sender rules, newest first", () =>
    Effect.gen(function* () {
      const seeded = yield* seedAccount("settings");
      const owner = {
        organizationId: seeded.organizationId,
        userId: seeded.userId,
      };
      const store = yield* AiStore;
      for (const [senderEmail, action, at] of [
        ["maya@fund.example", { _tag: "SkipInbox" } as const, 1000],
        ["news@list.example", { _tag: "Move", tab: "updates" } as const, 2000],
      ] as const) {
        yield* store.writeOverride({
          accountId: seeded.accountId,
          organizationId: seeded.organizationId,
          senderEmail,
          action,
          now: new Date(at),
        });
      }
      const settings = yield* MailSettings;

      const mailboxes = yield* settings.mailboxes(owner);
      const senders = yield* settings.senders(owner);

      expect(mailboxes).toEqual([
        {
          id: seeded.accountId,
          email: "owner@acme.test",
          provider: "gmail",
          status: "Live",
          statusReason: null,
          connection: null,
          grants: grantsOf(null),
        },
      ]);
      expect(senders).toEqual([
        {
          accountId: seeded.accountId,
          mailboxEmail: "owner@acme.test",
          senderEmail: "news@list.example",
          override: { _tag: "Move", tab: "updates" },
          updatedAt: new Date(2000),
        },
        {
          accountId: seeded.accountId,
          mailboxEmail: "owner@acme.test",
          senderEmail: "maya@fund.example",
          override: { _tag: "SkipInbox" },
          updatedAt: new Date(1000),
        },
      ]);
    })
  );

  it.effect("reimports only an owned, importable mailbox", () =>
    Effect.gen(function* () {
      const seeded = yield* seedAccount("reimport");
      const stranger = yield* seedAccount("reimport-stranger");
      const owner = {
        organizationId: seeded.organizationId,
        userId: seeded.userId,
      };
      const settings = yield* MailSettings;

      const accepted = [
        yield* settings.reimport(owner, seeded.accountId),
        yield* settings.reimport(owner, stranger.accountId),
        yield* settings.reimport(owner, "not-a-mailbox"),
      ];

      expect(accepted).toEqual([true, false, false]);
      expect(yield* Ref.get(yield* EnqueuedJobs)).toEqual([
        { _tag: "BackfillPage", accountId: seeded.accountId, phase: "headers" },
      ]);
    })
  );

  it.effect("requests a permission only for an owned mailbox id", () =>
    Effect.gen(function* () {
      const seeded = yield* seedAccount("permission");
      const stranger = yield* seedAccount("permission-stranger");
      const owner = {
        organizationId: seeded.organizationId,
        userId: seeded.userId,
      };
      const settings = yield* MailSettings;

      expect([
        yield* settings.requestPermission(owner, seeded.accountId),
        yield* settings.requestPermission(owner, stranger.accountId),
        yield* settings.requestPermission(owner, "not-a-mailbox"),
      ]).toEqual([true, false, false]);
    })
  );
});
