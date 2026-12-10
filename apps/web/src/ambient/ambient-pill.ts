import type { RunState } from "@avazal/harnesses/schema/run-state";
import { isLive, latestPart } from "@avazal/schema/agents/runs/describe";
import { messageQuote } from "@avazal/schema/agents/runs/message-quote";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { hasSharedPreview } from "@/chat/messages/shared-message-content";
import { linkSegments } from "@/lib/links/linkify";

export type RunPhase = "running" | "done" | "failed";

export const runPhase = (state: RunState): RunPhase | null => {
  if (isLive(state)) {
    return "running";
  }
  if (state === "done" || state === "review") {
    return "done";
  }
  return state === "failed" ? "failed" : null;
};

const repeatsSharedLink = (message: ChatMessage, title: string) => {
  if (
    !message.attachments.some(
      (attachment) => attachment._tag === "MessageShare"
    )
  ) {
    return false;
  }
  const firstLine = messageQuote(message)
    .split("\n")
    .find((line) => line.trim() !== "")
    ?.trim();
  const shownTitle = title.endsWith("…") ? title.slice(0, -1) : title;
  if (
    firstLine === undefined ||
    !(
      firstLine === title ||
      (shownTitle !== title && firstLine.startsWith(shownTitle))
    )
  ) {
    return false;
  }
  const previewed = hasSharedPreview(message.attachments);
  return linkSegments(firstLine).some(
    (segment) =>
      segment.kind === "link" &&
      segment.start < shownTitle.length &&
      previewed(segment.href)
  );
};

export const runResult = (
  run: Pick<RunView, "title">,
  transcript: Transcript | undefined,
  sourceMessage?: ChatMessage
) => {
  const pullRequest =
    transcript === undefined
      ? undefined
      : latestPart(transcript, "PullRequest");
  if (pullRequest === undefined) {
    return sourceMessage !== undefined &&
      repeatsSharedLink(sourceMessage, run.title)
      ? null
      : run.title;
  }
  return pullRequest.number === null ? "PR" : `PR #${pullRequest.number}`;
};

export const pillRun = (triggerRuns: readonly RunView[]) =>
  triggerRuns
    .filter(({ state }) => runPhase(state) !== null)
    .reduce<RunView | null>(
      (latest, next) =>
        latest === null || next.createdAt > latest.createdAt ? next : latest,
      null
    );
