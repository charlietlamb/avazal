import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { Notice } from "@avazal/ui/components/notice/notice";
import { ProhibitIcon } from "@phosphor-icons/react";
import { MilestoneRow } from "@/components/agents/thread/milestone-row";

const NO_REASON = "The agent stopped without giving a reason.";

export function RunOutcome({
  transcript,
}: {
  readonly transcript: Transcript;
}) {
  if (transcript.state === "failed") {
    return (
      <Notice
        className="w-full max-w-none"
        data-run-failed=""
        role="alert"
        variant="failure"
      >
        <Notice.Icon />
        <Notice.Body>
          <Notice.Title>Run failed</Notice.Title>
          <Notice.Text>{transcript.reason ?? NO_REASON}</Notice.Text>
        </Notice.Body>
      </Notice>
    );
  }
  if (transcript.state === "cancelled") {
    return (
      <MilestoneRow icon={<ProhibitIcon />}>
        Run cancelled
        {transcript.reason === null ? null : (
          <span className="text-ink-faint"> · {transcript.reason}</span>
        )}
      </MilestoneRow>
    );
  }
  return null;
}
