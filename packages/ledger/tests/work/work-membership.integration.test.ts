import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { work } from "../support/test-store";
import {
  attached,
  deploy,
  derive,
  idOf,
  item,
  lifecycle,
  link,
  message,
  partOf,
  pr,
  stamp,
  ticket,
  workLayer,
  write,
} from "./work-support";

it.live(workLayer)("work membership", (test) => {
  test.effect("a lone PR and a lone ticket each get a work item", () =>
    Effect.gen(function* () {
      const org = "org_work_alone";
      yield* stamp(org, pr(1));
      yield* stamp(org, ticket(1));
      yield* derive(org, 0);
      const members = yield* partOf(org);
      expect(members.get(pr(1))).toBe(idOf(org, pr(1)));
      expect(members.get(ticket(1))).toBe(idOf(org, ticket(1)));
      expect(yield* lifecycle(org, idOf(org, pr(1)))).toEqual(["opened"]);
    })
  );

  test.effect("a bridge merges into the older item and keeps its id", () =>
    Effect.gen(function* () {
      const org = "org_work_merge";
      yield* stamp(org, pr(1));
      yield* stamp(org, ticket(1));
      const cursor = yield* derive(org, 0);
      yield* link(org, pr(1), ticket(1));
      yield* derive(org, cursor);
      const members = yield* partOf(org);
      expect(members.get(ticket(1))).toBe(idOf(org, pr(1)));
      expect(members.get(pr(1))).toBe(idOf(org, pr(1)));
      expect(yield* item(org, idOf(org, ticket(1)))).toEqual({
        state: "merged",
        merged_into: idOf(org, pr(1)),
      });
      expect(yield* lifecycle(org, idOf(org, pr(1)))).toEqual([
        "opened",
        "merged",
      ]);
    })
  );

  test.effect(
    "the oldest anchor names the item whichever way links point or arrive",
    () =>
      Effect.gen(function* () {
        const org = "org_work_oldest_anchor";
        yield* stamp(org, ticket(1));
        yield* stamp(org, pr(1));
        yield* link(org, pr(1), ticket(1));
        const cursor = yield* derive(org, 0);
        yield* stamp(org, pr(2));
        yield* link(org, pr(1), pr(2), "parent_of");
        yield* derive(org, cursor);
        const members = yield* partOf(org);
        for (const subject of [ticket(1), pr(1), pr(2)]) {
          expect(members.get(subject)).toBe(idOf(org, ticket(1)));
        }
        for (const subject of [pr(1), pr(2)]) {
          expect(yield* item(org, idOf(org, subject))).toEqual({
            state: "merged",
            merged_into: idOf(org, ticket(1)),
          });
        }
      })
  );

  test.effect("a rejection splits the item and each part gets its own id", () =>
    Effect.gen(function* () {
      const org = "org_work_split";
      yield* stamp(org, ticket(1));
      yield* stamp(org, pr(1));
      yield* stamp(org, pr(2));
      yield* link(org, pr(1), ticket(1));
      yield* link(org, pr(2), ticket(1));
      yield* link(org, pr(2), ticket(1), "about");
      const cursor = yield* derive(org, 0);
      const root = idOf(org, ticket(1));
      expect([...(yield* partOf(org)).values()]).toEqual([root, root, root]);
      yield* link(org, pr(2), ticket(1), "implements", "rejected");
      yield* derive(org, cursor);
      const members = yield* partOf(org);
      expect(members.get(pr(2))).toBe(idOf(org, pr(2)));
      expect(members.get(pr(1))).toBe(root);
      expect(yield* item(org, idOf(org, pr(2)))).toEqual({
        state: "open",
        merged_into: null,
      });
      expect(yield* lifecycle(org, root)).toContain("split");
    })
  );

  test.effect("a multi-key standup touches work and never joins it", () =>
    Effect.gen(function* () {
      const org = "org_work_standup";
      yield* stamp(org, pr(1));
      yield* stamp(org, pr(2));
      yield* stamp(org, message(1));
      yield* link(org, message(1), pr(1), "touches");
      yield* link(org, message(1), pr(2), "touches");
      yield* link(org, message(1), pr(1), "mentions");
      yield* derive(org, 0);
      const members = yield* partOf(org);
      expect(members.has(message(1))).toBe(false);
      expect(members.get(pr(1))).not.toBe(members.get(pr(2)));
      expect(
        (yield* attached(org, message(1))).map(({ kind }) => kind)
      ).toEqual(["touches", "touches"]);
    })
  );

  test.effect("a deploy that ships several PRs never merges them", () =>
    Effect.gen(function* () {
      const org = "org_work_deploy";
      yield* stamp(org, pr(1));
      yield* stamp(org, pr(2));
      yield* stamp(org, deploy(1));
      yield* link(org, deploy(1), pr(1), "ships", "extracted");
      yield* link(org, deploy(1), pr(2), "contains", "extracted");
      yield* derive(org, 0);
      const members = yield* partOf(org);
      expect(members.get(pr(1))).not.toBe(members.get(pr(2)));
      expect(members.has(deploy(1))).toBe(false);
      expect(
        (yield* attached(org, deploy(1)))
          .map(({ work_id }) => work_id)
          .toSorted()
      ).toEqual([idOf(org, pr(1)), idOf(org, pr(2))].toSorted());
    })
  );

  test.effect("work.get names the item and reads its board state", () =>
    Effect.gen(function* () {
      const org = "org_work_headline";
      yield* stamp(org, pr(1), { state: "merged" });
      yield* write(org, deploy(1), "github.deployment.success");
      yield* link(org, deploy(1), pr(1), "ships", "extracted");
      yield* derive(org, 0);
      const view = yield* work(org, pr(1));
      const latest = view.events.filter((e) => e.subject === pr(1)).at(-1);
      expect(view.key).toBe("app#1");
      expect(view.title).toBe(latest?.title ?? "");
      expect(view.board).toBe("shipped");
      yield* write(org, deploy(2), "github.deployment.failure");
      yield* link(org, deploy(2), pr(1), "ships", "extracted");
      yield* derive(org, 0);
      expect((yield* work(org, pr(1))).board).toBe("deploy_failed");
    })
  );

  test.effect("work.get includes the replies in a member thread", () =>
    Effect.gen(function* () {
      const org = "org_work_replies";
      yield* stamp(org, pr(1), { state: "open" });
      yield* write(org, message(2), "slack.message.posted");
      yield* write(org, message(3), "slack.message.posted", {}, undefined, {
        refs: [{ to: message(2), rel: "replies_to" }],
      });
      yield* link(org, message(2), pr(1), "discusses", "auto");
      yield* derive(org, 0);
      const view = yield* work(org, pr(1));
      expect(view.events.map((event) => String(event.subject))).toContain(
        message(3)
      );
    })
  );

  test.effect("identical subjects in two orgs never share work", () =>
    Effect.gen(function* () {
      yield* stamp("org_work_a", pr(1));
      yield* stamp("org_work_a", ticket(1));
      yield* stamp("org_work_b", pr(1));
      yield* stamp("org_work_b", ticket(1));
      yield* link("org_work_a", pr(1), ticket(1));
      yield* derive("org_work_a", 0);
      yield* derive("org_work_b", 0);
      const first = yield* partOf("org_work_a");
      const second = yield* partOf("org_work_b");
      expect(first.get(ticket(1))).toBe(first.get(pr(1)));
      expect(second.get(ticket(1))).not.toBe(second.get(pr(1)));
      expect(second.get(pr(1))).not.toBe(first.get(pr(1)));
    })
  );
});
