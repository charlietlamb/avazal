import { Effect } from "effect";
import { scenario } from "../catalogue/scenario";
import { merge, openPull } from "../harness/github-steps";
import { botSay, say } from "../harness/slack-steps";
import { daysAgo } from "../harness/timeline";
import { pulls, REPO } from "../org/cast";
import { tsOf } from "../org/slack-events";

const { number } = pulls.exportFix;
const PULL = `<https://github.com/${REPO}/pull/${number}|PR #${number}>`;
const { day } = daysAgo(1);

export const deploys = scenario({
  name: "a deploy bot ships a merged pull request to production",
  sees: () => ({}),
  story: (org) =>
    Effect.gen(function* () {
      yield* openPull(org, "exportFix", "dan", "Pages the Globex export", {
        day,
        hour: 9,
      });
      yield* merge(org, "exportFix", "dan", { day, hour: 10 });
      const root = yield* botSay(
        org,
        `:rocket: *main2prod* Deploying ${PULL} to production`,
        { in: "shipped", at: { day, hour: 11 } }
      );
      const thread = { ts: tsOf(root) };
      const at = (minute: number) => ({ day, hour: 11, minute });
      yield* botSay(org, "Running database migrations (3/5)", {
        in: "shipped",
        at: at(2),
        thread,
      });
      yield* say(org, "maya", "Watching the export error rate", {
        in: "shipped",
        at: at(3),
        thread,
      });
      yield* say(org, "dan", "Release notes posted", {
        in: "shipped",
        at: at(4),
        thread,
        app: "NOTES",
      });
      yield* botSay(org, ":white_check_mark: Production swap complete", {
        in: "shipped",
        at: at(6),
        thread,
      });
      return { root };
    }),
});
