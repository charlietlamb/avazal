import {
  caption,
  click,
  fireAndAwait,
  hold,
  type Step,
  type Storyboard,
  uncaption,
  waitFor,
} from "../steps";
import { css, pill, rail } from "../targets";

const topRow = css("[data-design=row]");

export const mailArrives: readonly Step[] = [
  click(pill("Needs reply"), 300),
  caption("New mail arrives", "Watch the top of the inbox"),
  hold(1400),
  fireAndAwait("email-investor", topRow, 1000),
  caption(
    "Classified and drafted on arrival",
    "Needs reply, with a draft already written in your voice"
  ),
  hold(2200),
];

export const liveEmail: Storyboard = {
  name: "live-email",
  title: "A new email, handled live",
  summary: "Mail arrives mid-demo, lands in Needs reply with a draft waiting",
  steps: [
    click(rail("Email"), 300),
    waitFor(topRow, 900),
    ...mailArrives,
    click(topRow, 2800),
    uncaption,
    hold(800),
  ],
};
