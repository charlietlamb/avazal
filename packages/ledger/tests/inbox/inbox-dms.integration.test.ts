import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { InboxDms } from "../../src/inbox/inbox-dms";
import { InboxSettingsStore } from "../../src/inbox/inbox-settings";
import { InboxDmsLive } from "../../src/inbox/store/inbox-dms-live";
import { InboxSettingsStoreLive } from "../../src/inbox/store/inbox-settings-live";
import { AskId, OrganizationId } from "../../src/schema/ids";
import { personOf } from "../../src/schema/person-of";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { Viewer } from "../../src/store/viewer";
import { fake, installWorkspace, uniqueId } from "../support/test-slack";
import { rows } from "../support/test-store";
import {
  OWNER_USER,
  senderLayer,
  triggerLayer,
} from "../triggers/trigger-support";
import { ask, CHARLIE, join, post } from "./inbox-support";

const layer = Layer.mergeAll(
  InboxDmsLive.pipe(Layer.provide(senderLayer)),
  InboxSettingsStoreLive.pipe(Layer.provide(JevMeterLive))
).pipe(Layer.provideMerge(triggerLayer));

const OWNER = personOf(OWNER_USER);

const asOwner = (org: string) =>
  Effect.provideService(Viewer, {
    orgId: OrganizationId.make(org),
    principal: OWNER,
    person: OWNER,
  });

const settings = (org: string) =>
  Effect.flatMap(InboxSettingsStore, (store) => store.get).pipe(
    asOwner(org),
    Effect.orDie
  );

const dmsOn = (org: string, slackDms: boolean) =>
  Effect.flatMap(InboxSettingsStore, (store) =>
    store.set({ sensitivity: "quiet", note: "", slackDms })
  ).pipe(asOwner(org), Effect.orDie);

const pass = Effect.flatMap(InboxDms, (dms) => dms.runOnce).pipe(Effect.orDie);

const asked = (org: string, n: number, offsetMs: number) =>
  Effect.gen(function* () {
    const at = new Date(Date.now() + offsetMs).toISOString();
    const event = yield* post(org, `slack:C1/${n}.000`, undefined, {
      at,
      text: `@charlie can you check invoice ${n}?`,
    });
    const id = AskId.make(`ask_${String(n).padStart(26, "0")}`);
    yield* ask(org, { id, event, root: `slack:C1/${n}.000` });
    return id;
  });

const dmsTo = (slackUserId: string) =>
  fake.calls.filter(
    ({ method, params }) =>
      method === "chat.postMessage" && params.get("channel") === slackUserId
  );

const connect = (org: string) =>
  Effect.gen(function* () {
    const teamId = uniqueId("T");
    const slackUserId = uniqueId("U");
    yield* installWorkspace(org, { teamId, bot: uniqueId("UBOT") });
    yield* installWorkspace(org, { teamId, userId: OWNER_USER, slackUserId });
    return slackUserId;
  });

it.live(layer)("inbox Slack DMs", (test) => {
  test.effect("one DM per new inbox item while the toggle is on", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_");
      const slackUserId = yield* connect(org);
      yield* join(org, CHARLIE, OWNER);
      expect(yield* settings(org)).toMatchObject({
        slackDms: false,
        slackConnected: true,
      });

      yield* asked(org, 1, -60_000);
      expect(yield* pass).toBe(0);

      expect(yield* dmsOn(org, true)).toMatchObject({ slackDms: true });
      expect(yield* pass).toBe(0);

      const second = yield* asked(org, 2, 60_000);
      expect(yield* pass).toBe(1);
      expect(yield* pass).toBe(0);
      yield* dmsOn(org, true);
      expect(yield* pass).toBe(0);

      const sent = dmsTo(slackUserId);
      expect(sent).toHaveLength(1);
      const text = sent[0]?.params.get("text") ?? "";
      expect(text).toContain("needs you");
      expect(text).toContain(`/inbox?open=${second}|Open in Avazal>`);
      expect(
        yield* rows(
          sql`select ask_id, outcome from ledger.inbox_dms where org_id = ${org}`
        )
      ).toEqual([{ ask_id: second, outcome: "sent" }]);

      yield* dmsOn(org, false);
      yield* asked(org, 3, 120_000);
      expect(yield* pass).toBe(0);
      expect(dmsTo(slackUserId)).toHaveLength(1);
    })
  );

  test.effect("without a Slack connection the toggle sends nothing", () =>
    Effect.gen(function* () {
      const org = uniqueId("org_inbox_dms_off_");
      yield* join(org, CHARLIE, OWNER);
      yield* dmsOn(org, true);
      expect(yield* settings(org)).toMatchObject({
        slackDms: true,
        slackConnected: false,
      });
      yield* asked(org, 4, 60_000);
      expect(yield* pass).toBe(0);
      expect(
        yield* rows(
          sql`select ask_id from ledger.inbox_dms where org_id = ${org}`
        )
      ).toEqual([]);
    })
  );
});
