import type { RunView } from "@avazal/schema/agents/runs/run";
import type {
  QuestionPart,
  Transcript,
} from "@avazal/schema/agents/runs/transcript";
import { RunCardAnswers } from "@/components/chat/message/run-card/run-card-answers";

export function RunCardQuestion({
  question,
  run,
  transcript,
}: {
  readonly question: QuestionPart;
  readonly run: RunView;
  readonly transcript: Transcript;
}) {
  return (
    <>
      <p className="line-clamp-3 font-medium text-ink text-label leading-4.5">
        {question.text}
      </p>
      <RunCardAnswers question={question} run={run} transcript={transcript} />
    </>
  );
}
