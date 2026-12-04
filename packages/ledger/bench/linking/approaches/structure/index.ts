import type { LinkApproach } from "../../arena/contract";
import { decide } from "./approach";
import type { FeedbackConfig } from "./feedback";
import { hybrid } from "./hybrid";
import { choiceJudge } from "./jev-choice";
import { flatExactMargins, type Hybrid, type Variant } from "./variants";

const isHybrid = (variant: Variant): variant is Hybrid =>
  Object.hasOwn(flatExactMargins, variant);

export const structure = (
  variant: Variant,
  feedback?: FeedbackConfig
): LinkApproach => ({
  name: `structure-${variant}`,
  version: "1",
  decide: (focal, view, jev) =>
    isHybrid(variant)
      ? hybrid(
          focal,
          view.events,
          choiceJudge(jev),
          choiceJudge(jev, flatExactMargins[variant])
        )
      : decide(variant, focal, view.events, choiceJudge(jev), feedback),
});

export default structure("hierarchy");
