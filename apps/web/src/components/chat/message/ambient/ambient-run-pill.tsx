import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { LinkSimpleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useLiveTranscript } from "@/agents/use-live-transcript";
import { runPhase, runResult } from "@/ambient/ambient-pill";
import { RunStateMark } from "@/components/agents/run-state-mark";
import {
  AMBIENT_LINK,
  AmbientChip,
} from "@/components/chat/message/ambient/ambient-chip";
import { useRunLinkClick } from "@/objects/runs/use-run-link-click";

export function AmbientRunPill({
  run,
  sourceMessage,
}: {
  readonly run: RunView;
  readonly sourceMessage?: ChatMessage;
}) {
  const transcript = useLiveTranscript(run);
  const openRun = useRunLinkClick(run.id);
  const state = transcript?.state ?? run.state;
  const phase = runPhase(state);
  if (phase === null) {
    return null;
  }
  const done = phase === "done";
  const label = done
    ? runResult(run, transcript, sourceMessage)
    : HARNESS_INFO[run.harness].name;
  if (label === null) {
    return null;
  }
  return (
    <AmbientChip
      data-ambient-pill={phase}
      lead={
        done ? (
          <LinkSimpleIcon
            aria-hidden
            className="size-2.5 shrink-0 text-ink-faint"
            weight="bold"
          />
        ) : (
          <RunStateMark size={10} state={state} />
        )
      }
    >
      <Link
        className={AMBIENT_LINK}
        search={{ run: run.id }}
        to="/w/agents"
        {...openRun}
      >
        {label}
      </Link>
    </AmbientChip>
  );
}
