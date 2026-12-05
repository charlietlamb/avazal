import type { JevClient, LinkApproach } from "../../arena/contract";
import { contextInput } from "./context-input";
import { decideContext } from "./decide-context";
import type { Mode } from "./shortlist";

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
};

const repeat = option("--context-repeat", "0");
if (repeat !== "0" && repeat !== "1" && repeat !== "2" && repeat !== "3") {
  throw new Error("--context-repeat must be one of: 1, 2, 3");
}

const repeatedJudge =
  (mode: Mode, decide: JevClient["decide"]): JevClient["decide"] =>
  (state, questions) =>
    decide(
      state,
      questions.map((question) => ({
        ...question,
        benchCacheScope: `context:${mode}:${repeat}`,
      }))
    );

const approach = (mode: Mode) =>
  ({
    name: `context-${mode}`,
    version: "1",
    decide: (focal, view, jev) =>
      decideContext(
        mode,
        focal,
        contextInput(view),
        repeat === "0" ? jev.decide : repeatedJudge(mode, jev.decide)
      ),
  }) satisfies LinkApproach;

export const variants = {
  plain: approach("plain"),
  conversation: approach("conversation"),
  "event-card": approach("event-card"),
  "conversation-summary": approach("conversation-summary"),
  "rolling-window": approach("rolling-window"),
  "work-card": approach("work-card"),
  "focused-work-card": approach("focused-work-card"),
  history: approach("history"),
};

const mode = option("--context-mode", "conversation");

if (!(mode && Object.hasOwn(variants, mode))) {
  throw new Error(
    `--context-mode must be one of: ${Object.keys(variants).join(", ")}`
  );
}

export default variants[mode as Mode];
