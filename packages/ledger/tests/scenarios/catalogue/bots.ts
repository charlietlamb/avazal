import { Effect } from "effect";
import { merge } from "../harness/github-steps";
import { botSay, botUserSay, mention, say } from "../harness/slack-steps";
import { northwindAsked } from "../stories/questions";
import { onReview, onThread, replies } from "./resolve-cues";
import { type Scenario, scenario } from "./scenario";

const APP = "07ZAPIER";
const ASK = `${mention("charlie")} can you review the Acme webhook retry cap?`;
const nothing = () => ({ charlie: { needsYou: [], done: [] } });

export const bots: readonly Scenario[] = [
  scenario({
    name: "bots: an app post carrying a user that mentions you makes no ask",
    story: (org) =>
      Effect.as(
        say(org, "maya", ASK, { in: "support", at: { day: 4 }, app: APP }),
        {}
      ),
    sees: nothing,
  }),
  scenario({
    name: "bots: a Slack user users.info reports as a bot makes no ask",
    story: (org) =>
      Effect.as(
        botUserSay(org, `U${APP}`, ASK, { in: "support", at: { day: 4 } }),
        {}
      ),
    sees: nothing,
  }),
  scenario({
    name: "bots: a bot reply in the thread keeps the Reply",
    story: (org) =>
      Effect.gen(function* () {
        const ask = yield* northwindAsked(org);
        yield* botSay(org, replies.teammate.text, {
          in: "support",
          at: { day: 6, hour: 11 },
          thread: ask,
        });
        return { ask: ask.subject };
      }),
    sees: ({ ask }) => ({
      charlie: { needsYou: [{ root: ask, shownAs: "reply" }] },
    }),
  }),
  ...Object.entries(replies).map(([role, { who, text }]) =>
    onThread(
      `bots: an app reply written as the ${role} keeps the Reply`,
      who,
      text,
      undefined,
      APP
    )
  ),
  onReview(
    "bots: a bot merging the pull request still resolves the Decide",
    (org) => merge(org, "retries", "mergify", { day: 8, hour: 9 }),
    "resolved answered",
    "merged"
  ),
];
