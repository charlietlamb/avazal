import { isLive, latestPart } from "@avazal/schema/agents/runs/describe";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import type { MessageAmbient, RelatedLink } from "@avazal/schema/ambient/api";
import type { AmbientEffect, ReceiptId } from "@avazal/schema/ambient/effects";
import type { LinkId } from "@avazal/schema/ambient/links";

export type PillUndo =
  | { readonly _tag: "Unlink"; readonly linkId: LinkId }
  | {
      readonly _tag: "Undo";
      readonly linkId: LinkId;
      readonly receiptId: ReceiptId;
    };

export type AmbientPill =
  | { readonly _tag: "Run"; readonly run: RunView }
  | {
      readonly _tag: "Link";
      readonly link: RelatedLink;
      readonly undo: PillUndo;
    };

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

export const runResult = (
  run: Pick<RunView, "title">,
  transcript: Transcript | undefined
) => {
  const pullRequest =
    transcript === undefined
      ? undefined
      : latestPart(transcript, "PullRequest");
  if (pullRequest === undefined) {
    return run.title;
  }
  return pullRequest.number === null ? "PR" : `PR #${pullRequest.number}`;
};

const linkOf = (effect: AmbientEffect) =>
  effect._tag === "AddLink" || effect._tag === "CreateTask"
    ? effect.linkId
    : undefined;

const undoOf = (ambient: MessageAmbient, link: RelatedLink): PillUndo => {
  const receipt = ambient.effects.find(
    ({ effect, undoneAt }) =>
      undoneAt === undefined && linkOf(effect) === link.id
  );
  return receipt === undefined
    ? { _tag: "Unlink", linkId: link.id }
    : { _tag: "Undo", linkId: link.id, receiptId: receipt.id };
};

export const ambientPill = (
  ambient: MessageAmbient | undefined,
  triggerRuns: readonly RunView[]
): AmbientPill | null => {
  const run = triggerRuns
    .filter(({ state }) => runPhase(state) !== null)
    .reduce<RunView | undefined>(
      (latest, next) =>
        latest === undefined || next.createdAt > latest.createdAt
          ? next
          : latest,
      undefined
    );
  if (run !== undefined) {
    return { _tag: "Run", run };
  }
  const link = ambient?.links[0];
  return ambient === undefined || link === undefined
    ? null
    : { _tag: "Link", link, undo: undoOf(ambient, link) };
};

export const withoutLink = (
  ambient: MessageAmbient,
  linkId: LinkId
): MessageAmbient => ({
  ...ambient,
  links: ambient.links.filter(({ id }) => id !== linkId),
});
