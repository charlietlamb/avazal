import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { InboxSettingsStore } from "../../src/inbox/inbox-settings";
import { InboxSettingsStoreLive } from "../../src/inbox/store/inbox-settings-live";
import { InboxStoreLive } from "../../src/inbox/store/inbox-store-live";
import { OrganizationId } from "../../src/schema/ids";
import type { InboxSettingsInput } from "../../src/schema/inbox-settings";
import { JevMeterLive } from "../../src/store/usage/jev-meter-live";
import { Viewer } from "../../src/store/viewer";
import {
  answerBy,
  jev,
  judgeAll,
  judgeStores,
  MAYA,
  say,
} from "../asks/judge-support";
import { withStore } from "../support/test-store";
import { CHARLIE, group, inbox, join, personOf } from "./inbox-support";

const layer = withStore(
  Layer.mergeAll(
    judgeStores,
    InboxStoreLive,
    InboxSettingsStoreLive.pipe(
      Layer.provide(Layer.mergeAll(jev.layer, JevMeterLive))
    )
  )
);

const CONTRACT = "can you sign off the Acme contract today?";
const REVIEW = "can you review the PR for the deploy script?";
const ROUTINE = "no rush, can you update the handbook link?";

const SKIP = { skip: 0.9, flag: 0.05, neutral: 0.05 };

const textOf = (state: unknown) => JSON.stringify(state);

const answering = ({ state }: { readonly state: unknown }) => {
  const text = textOf(state);
  return {
    asksAction: text.includes("can you") ? 0.92 : 0.05,
    important: text.includes("no rush") ? 0.3 : 0.9,
    aboutCode: text.includes("PR") ? 0.95 : 0.05,
    ...(text.includes("Ignore code") ? { code: SKIP } : {}),
  };
};

const asCharlie = (org: string) =>
  Effect.provideService(Viewer, {
    orgId: OrganizationId.make(org),
    principal: personOf(CHARLIE),
    person: personOf(CHARLIE),
  });

const tune = (org: string, input: InboxSettingsInput) =>
  Effect.flatMap(InboxSettingsStore, (store) => store.set(input)).pipe(
    asCharlie(org),
    Effect.orDie
  );

const settingsOf = (org: string) =>
  Effect.flatMap(InboxSettingsStore, (store) => store.get).pipe(
    asCharlie(org),
    Effect.orDie
  );

const shown = (org: string) =>
  Effect.map(group(org, CHARLIE, "needsYou"), (items) =>
    items.map((item) => item.title).sort()
  );

const seed = (org: string) =>
  Effect.gen(function* () {
    yield* join(org, CHARLIE);
    for (const [n, text] of [CONTRACT, REVIEW, ROUTINE].entries()) {
      yield* say(org, MAYA, `@charlie ${text}`, `2026-12-06T09:0${n}:00Z`, {
        mentions: ["UCHARLIE"],
        subject: `slack:C2/${n + 1}.000`,
      });
    }
    yield* judgeAll(org);
  });

it.live(layer)("inbox sensitivity", (test) => {
  test.effect("quiet by default, louder stops add routine asks", () =>
    Effect.gen(function* () {
      const org = "org_sensitivity_stops";
      answerBy(answering);
      yield* seed(org);
      expect(yield* settingsOf(org)).toEqual({
        sensitivity: "quiet",
        note: "",
        picks: {},
        slackDms: true,
        slackConnected: false,
      });
      const quiet = yield* shown(org);
      expect(quiet).toHaveLength(2);
      expect(quiet.join()).not.toContain("handbook");

      yield* tune(org, { sensitivity: "balanced", note: "" });
      expect(yield* shown(org)).toHaveLength(3);
      yield* tune(org, { sensitivity: "all", note: "" });
      expect(yield* shown(org)).toHaveLength(3);
    })
  );

  test.effect("Undo restores a judgment clear even in Quiet", () =>
    Effect.gen(function* () {
      const org = "org_sensitivity_keep";
      answerBy(answering);
      yield* seed(org);
      yield* tune(org, { sensitivity: "balanced", note: "" });
      const routine = (yield* group(org, CHARLIE, "needsYou")).find(
        (item) =>
          item.cause?._tag === "asked" &&
          item.cause.event.subject === "slack:C2/3.000"
      );
      if (routine === undefined) {
        throw new Error("Expected a routine ask in Balanced");
      }

      answerBy(() => ({ withdraws: 0.9 }));
      yield* say(
        org,
        MAYA,
        "never mind, fixed the link",
        "2026-12-06T09:03:00Z",
        {
          reply: "slack:C2/3.000",
        }
      );
      yield* judgeAll(org);
      yield* tune(org, { sensitivity: "quiet", note: "" });
      const [cleared] = yield* group(org, CHARLIE, "done");
      if (
        cleared?.cause?._tag !== "resolved" ||
        cleared.cause.by !== "withdrawn"
      ) {
        throw new Error("Expected a resolved cause");
      }
      const keptSeq = cleared.cause.event.seq;
      yield* inbox(org, CHARLIE, (store) =>
        store.mark({ ask: routine.ask, mark: "kept", keptSeq })
      );
      expect(
        (yield* group(org, CHARLIE, "needsYou")).map(({ ask }) => ask)
      ).toContain(routine.ask);
    })
  );

  test.effect("a note is read once into picks and skips what it names", () =>
    Effect.gen(function* () {
      const org = "org_sensitivity_note";
      answerBy(answering);
      yield* seed(org);
      const calls = jev.calls().length;
      const saved = yield* tune(org, {
        sensitivity: "all",
        note: "Ignore code events.",
      });
      expect(saved.picks).toEqual({ code: "skip" });
      expect(jev.calls()).toHaveLength(calls + 1);
      const titles = yield* shown(org);
      expect(titles).toHaveLength(2);
      expect(titles.join()).not.toContain("PR");

      yield* tune(org, { sensitivity: "quiet", note: "Ignore code events." });
      expect(jev.calls()).toHaveLength(calls + 1);
      expect(yield* shown(org)).toHaveLength(1);

      yield* tune(org, { sensitivity: "quiet", note: "" });
      expect((yield* settingsOf(org)).picks).toEqual({});
      expect(yield* shown(org)).toHaveLength(2);
    })
  );
});
