import type { LinkApproach } from "../../arena/contract";
import { contextInput } from "./context-input";
import { decideContext } from "./decide-context";
import type { Mode } from "./shortlist";

const approach = (mode: Mode): LinkApproach => ({
  name: `context-${mode}`,
  version: "1",
  decide: (focal, view, jev) =>
    decideContext(mode, focal, contextInput(view), jev.decide),
});

export const variants = {
  plain: approach("plain"),
  conversation: approach("conversation"),
  "event-card": approach("event-card"),
  "work-card": approach("work-card"),
  history: approach("history"),
};

export default variants.conversation;
