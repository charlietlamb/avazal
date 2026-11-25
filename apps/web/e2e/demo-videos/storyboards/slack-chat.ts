import type { Page } from "@playwright/test";
import {
  caption,
  click,
  hold,
  hover,
  type Step,
  type Storyboard,
  type,
  uncaption,
  waitFor,
} from "../steps";
import { css, link, rail } from "../targets";

const REPLIES = /\d+ replies/;
const SEND = /^Send/;
const EYES = /^👀/;
const ANY = /./;

const replies = link(REPLIES);
const threadReply = (page: Page) =>
  page.getByRole("textbox", { name: "Reply…" });
const threadSend = (page: Page) =>
  page.getByRole("button", { name: SEND }).last();
const reaction = (page: Page) =>
  page.locator("article button", { hasText: EYES });

export const openChannel: readonly Step[] = [
  caption("Your Slack, right next to your mail"),
  click(rail("Home"), 300),
  waitFor(replies, 1800),
];

export const threadAndReact: readonly Step[] = [
  caption("Threads open beside the conversation"),
  click(replies, 1400),
  click(reaction, 1000),
  caption("Reply without leaving the channel"),
  click(threadReply, 300),
  type("Great work all. Sending it to Northwind this afternoon 🚀", 600),
  click(threadSend, 1800),
];

export const slackChat: Storyboard = {
  name: "slack-chat",
  title: "Slack chat",
  summary: "Channels, threads, reactions and replies inside Avazal",
  steps: [
    ...openChannel,
    hover(css("article", ANY), 900),
    ...threadAndReact,
    uncaption,
    hold(800),
  ],
};
