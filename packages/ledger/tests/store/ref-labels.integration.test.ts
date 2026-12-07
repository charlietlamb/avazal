import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { live, minutesAgo, note } from "../support/notes";
import { append, search, seedSource, storeLayer } from "../support/test-store";

const ORG = "org_ref_labels";
const SOURCE = "src_ref_labels";
const ROOT = "slack:C07TEAM:1796654964.191789";
const team = { channel: "C07TEAM", channelName: "team" };

const labels = (page: {
  items: ReadonlyArray<{ refs: ReadonlyArray<{ label?: string }> }>;
}) => page.items.flatMap((item) => item.refs.map((ref) => ref.label));

it.live(storeLayer())("ref labels", (test) => {
  test.effect("a reply names its thread by the root's author and channel", () =>
    Effect.gen(function* () {
      yield* seedSource(ORG, SOURCE);
      yield* append(
        ORG,
        live(SOURCE, [
          note("root", {
            subject: ROOT,
            title: "Message in #team",
            occurredAt: minutesAgo(10),
            data: { ...team, actorName: "Ayush Rodrigues" },
          }),
          note("reply", {
            subject: "slack:C07TEAM:1796655120.004100",
            title: "Message in #team",
            occurredAt: minutesAgo(5),
            data: team,
            refs: [{ to: ROOT, rel: "replies_to" }],
          }),
          note("orphan", {
            subject: "slack:C07TEAM:1796655300.008200",
            title: "Message in #team",
            occurredAt: minutesAgo(1),
            data: team,
            refs: [
              { to: "slack:C07TEAM:1796600000.000100", rel: "replies_to" },
            ],
          }),
        ])
      );
      const found = yield* search(ORG, { limit: 10, format: "detailed" });
      expect(labels(found)).toEqual([
        "Thread in #team",
        "Ayush's thread in #team",
      ]);
      const concise = yield* search(ORG, { limit: 10 });
      expect(labels(concise)).toEqual([
        "Slack thread",
        "Ayush's thread in #team",
      ]);
    })
  );
});
