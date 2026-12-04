import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import type { JevClient } from "../../arena/contract";
import type { ContextInput } from "./context-input";
import { conversationOf } from "./conversation";
import { judgeContext } from "./judge-context";
import { propagate } from "./propagate";
import type { Mode } from "./shortlist";

export const decideContext = (
  mode: Mode,
  focal: LinkInput,
  input: ContextInput,
  judge: JevClient["decide"]
) =>
  Effect.gen(function* () {
    if (mode === "event-card") {
      const { extracts } = conversationOf(focal, input.events);
      const { decisions } = yield* judgeContext(
        focal,
        extracts,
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
