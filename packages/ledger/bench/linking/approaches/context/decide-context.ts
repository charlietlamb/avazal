import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import type { JevClient } from "../../arena/contract";
import type { ContextInput } from "./context-input";
import { conversationOf } from "./conversation";
import { judgeContext } from "./judge-context";
import { propagate } from "./propagate";
import type { Mode } from "./shortlist";
import { summarizeConversation } from "./summarize-conversation";

export const decideContext = (
  mode: Mode,
  focal: LinkInput,
  input: ContextInput,
  judge: JevClient["decide"]
) =>
  Effect.gen(function* () {
    if (
      mode === "event-card" ||
      mode === "rolling-window" ||
      mode === "conversation-summary"
    ) {
      const { extracts, rolling } = conversationOf(focal, input.events);
      const window = mode === "rolling-window" ? rolling : extracts;
      const context =
        mode === "conversation-summary"
          ? yield* summarizeConversation(focal, window, judge)
          : window;
      const { decisions } = yield* judgeContext(
        focal,
        context,
        input,
        mode,
        judge
      );
      return decisions;
    }
    if (mode !== "conversation") {
      const { decisions } = yield* judgeContext(focal, [], input, mode, judge);
      return decisions;
    }
    const { burst, earlierUnit } = conversationOf(focal, input.events);
    const [root, ...openingReplies] = earlierUnit;
    const context = [...burst, ...openingReplies];
    const { decisions, candidates } = yield* judgeContext(
      root ?? focal,
      context,
      input,
      mode,
      judge
    );
    return root
      ? yield* propagate(
          focal,
          [...burst, ...earlierUnit],
          decisions,
          candidates,
          judge
        )
      : decisions;
  }).pipe(Effect.withSpan("LinkingContext.decide"));
