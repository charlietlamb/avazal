import {
  caption,
  click,
  hold,
  hover,
  press,
  type Step,
  type Storyboard,
  uncaption,
  waitFor,
} from "../steps";
import { css, pill } from "../targets";

const firstRow = css("[data-design=row]");

export const sortedTabs: readonly Step[] = [
  waitFor(firstRow),
  caption(
    "One inbox, already triaged",
    "Avazal sorts every email by what it needs from you"
  ),
  hover(firstRow, 1800),
  click(pill("Needs reply"), 300),
  caption("Needs reply", "Only the threads waiting on you"),
  hold(1700),
  click(pill("Updates"), 300),
  caption("Updates", "Receipts, digests and alerts, out of your way"),
  hold(1600),
  click(pill("Other"), 1200),
];

const keyboardTriage: readonly Step[] = [
  click(pill("Needs reply"), 300),
  caption("Clear it from the keyboard", "J and K to move, E to mark done"),
  press("j", 520),
  press("j", 520),
  press("j", 900),
  press("e", 1100),
  press("e", 1500),
];

export const inboxTriage: Storyboard = {
  name: "inbox-triage",
  title: "Inbox triage",
  summary: "Tabs sort mail by what it needs; triage from the keyboard",
  steps: [...sortedTabs, ...keyboardTriage, uncaption, hold(900)],
};
