import type { LinkApproach } from "../../arena/contract";
import { decide, type Variant } from "./approach";
import type { FeedbackConfig } from "./feedback";
import { choiceJudge } from "./jev-choice";

export const variants = [
  "flat",
  "hierarchy",
  "collective",
  "online",
  "full-exact",
  "joint",
  "collective-review",
] as const;

export const structure = (
  variant: Variant,
  feedback?: FeedbackConfig
): LinkApproach => ({
  name: `structure-${variant}`,
  version: "1",
  decide: (focal, view, jev) =>
    decide(variant, focal, view.events, choiceJudge(jev), feedback),
});

export default structure("hierarchy");
