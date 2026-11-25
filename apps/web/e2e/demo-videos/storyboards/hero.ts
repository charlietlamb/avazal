import { caption, click, hold, type Storyboard, uncaption } from "../steps";
import { rail } from "../targets";
import { reviewDraft, sendDraft } from "./ai-draft";
import { jumpAnywhere } from "./command-menu";
import { sortedTabs } from "./inbox-triage";
import { mailArrives } from "./live-email";
import { openChannel, threadAndReact } from "./slack-chat";

export const hero: Storyboard = {
  name: "hero",
  title: "Avazal in 90 seconds",
  summary:
    "The best moments: triage, live mail with its draft, Slack and the command menu",
  steps: [
    caption(
      "Avazal",
      "Mail, Slack and calendar in one place, with the next step drafted"
    ),
    hold(2200),
    ...sortedTabs,
    ...mailArrives,
    ...reviewDraft,
    ...sendDraft,
    ...openChannel,
    ...threadAndReact,
    click(rail("Email"), 900),
    ...jumpAnywhere,
    caption("Avazal", "Everything your team reads, so you don't have to"),
    hold(2600),
    uncaption,
    hold(700),
  ],
};
