import type { Page } from "@playwright/test";
import {
  caption,
  click,
  fireAndAwait,
  hold,
  type Storyboard,
  uncaption,
  waitFor,
} from "../steps";
import { rail } from "../targets";

const REPLIES = /\d+ repl/;

const latest = (page: Page) => page.locator("main article").last();
const latestReplies = (page: Page) =>
  latest(page).getByRole("link", { name: REPLIES });

export const liveSlack: Storyboard = {
  name: "live-slack",
  title: "A Slack message, live",
  summary: "A teammate posts mid-demo, then a reply lands in its thread",
  steps: [
    click(rail("Home"), 300),
    waitFor(latest, 900),
    caption("Your team, in real time", "Slack messages arrive as they're sent"),
    hold(1800),
    fireAndAwait("slack-design", latest, 2200),
    caption("Replies thread in live too"),
    fireAndAwait("slack-reply-design", latest, 1800),
    click(latestReplies, 2600),
    uncaption,
    hold(800),
  ],
};
