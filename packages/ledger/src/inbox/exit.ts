import type { AskChain, Exit, ShownAs, Stage } from "../schema/inbox";

const SHOWN_EXITS: Record<ShownAs, Exit> = {
  decide: "review",
  tell: "tell",
  reply: "reply",
};

export const exitOf = (
  stage: Stage,
  shownAs: ShownAs | undefined,
  chain: AskChain | undefined
): Exit | undefined => {
  if (stage === "waiting") {
    return "comesBack";
  }
  if (shownAs === "reply" && chain !== undefined) {
    return "replyOrShip";
  }
  return shownAs && SHOWN_EXITS[shownAs];
};
