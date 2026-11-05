import { expect } from "bun:test";
import { grantsOf } from "@avazal/schema/deliverability";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { AiStore } from "../src/repositories/ai-store";
import { MailSettings, MailSettingsLive } from "../src/services/mail-settings";
import { LabelHarness } from "./label-harness";
import { seedAccount } from "./mail-seed";

const Harness = Layer.provideMerge(MailSettingsLive, LabelHarness);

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
});
