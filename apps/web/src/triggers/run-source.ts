import type { RunView } from "@avazal/schema/agents/runs/run";
import { LEVEL_LABEL } from "@/triggers/sensitivity";
import type { RunEntry } from "@/triggers/trigger-runs";

export interface SourceNames {
  readonly author: (run: RunView) => string | null;
  readonly channel: (conversationId: string) => string;
  readonly person: (userId: string) => string | null;
}

const STARTED: Readonly<Record<"manual" | "retry", string>> = {
  manual: "Run now",
  retry: "Retry",
};

const runSource = (run: RunView, names: SourceNames) => {
  if (run.cause === "schedule") {
    return "Schedule";
  }
  if (run.cause === "manual" || run.cause === "retry") {
    const by = names.person(run.requesterId);
    return by === null
      ? STARTED[run.cause]
      : `${STARTED[run.cause]} · by ${by}`;
  }
  const { source } = run;
  if (source._tag !== "ChatThread") {
    return run.title;
  }
  const who = names.author(run);
  const where = who === null ? source.label : `${who} in ${source.label}`;
  return source.excerpt ? `${where}: “${source.excerpt}”` : where;
};

const matchLabel = ({ match }: RunView) => {
  if (match === undefined) {
    return null;
  }
  const score = Math.max(match.typeP ?? 0, match.aboutP ?? 0);
  const level = `${LEVEL_LABEL[match.sensitivity]} match`;
  return score === 0 ? level : `${level} · ${Math.round(score * 100)}%`;
};

export const sourceLine = ({ run, skip }: RunEntry, names: SourceNames) => {
  if (run !== null) {
    const match = matchLabel(run);
    const source = runSource(run, names);
    return match === null ? source : `${source} · ${match}`;
  }
  return skip?.fired._tag === "Matched"
    ? `Message in #${names.channel(skip.fired.conversationId)}`
    : "Schedule";
};
