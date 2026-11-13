import type { RunView } from "@avazal/schema/agents/runs/run";
import type { TranscriptPart } from "@avazal/schema/agents/runs/transcript";
import { userRole } from "@/agents/thread-roles";
import { PullRequestPart } from "@/components/agents/thread/pull-request-part";
import { QuestionPart } from "@/components/agents/thread/question-part";
import { StepsPart } from "@/components/agents/thread/steps-part";
import { TextPart } from "@/components/agents/thread/text-part";
import { UserPart } from "@/components/agents/thread/user-part";

export function ThreadPart({
  index,
  parts,
  run,
}: {
  readonly index: number;
  readonly parts: readonly TranscriptPart[];
  readonly run: RunView;
}) {
  const part = parts[index];
  switch (part?._tag) {
    case "User":
      return <UserPart part={part} role={userRole(parts, index)} run={run} />;
    case "Text":
      return <TextPart part={part} />;
    case "Steps":
      return <StepsPart part={part} />;
    case "Question":
      return <QuestionPart part={part} runId={run.id} />;
    case "PullRequest":
      return <PullRequestPart part={part} />;
    default:
      return null;
  }
}
