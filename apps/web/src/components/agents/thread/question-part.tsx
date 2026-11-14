import { isFinal } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { QuestionPart as Question } from "@avazal/schema/agents/runs/transcript";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { useRunActions } from "@/agents/use-run-actions";
import { useAnswerKeys } from "@/components/agents/thread/use-answer-keys";

const OPTION =
  "flex h-8 w-full items-center gap-3 px-3 text-left text-ink-body text-label";

export function QuestionPart({
  part,
  run,
}: {
  readonly part: Question;
  readonly run: RunView;
}) {
  const actions = useRunActions(run.id);
  const answered = part.answer !== null;
  const closed = answered || isFinal(run.state);
  const answer = (option: { readonly label: string }) => {
    actions.answer(part.id, option.label).catch(() => undefined);
  };
  useAnswerKeys(part.options, !closed, answer);
  return (
    <section
      aria-label="Question"
      className="overflow-hidden rounded-lg border border-border"
      data-question={part.id}
    >
      <h3 className="px-3 py-2.5 font-semibold text-ink text-label leading-5">
        {part.text}
      </h3>
      <ul className="divide-y divide-border-subtle border-border-subtle border-t">
        {part.options.map((option, index) => {
          const chosen = part.answer?.text === option.label;
          return (
            <li key={option.label}>
              <button
                aria-pressed={answered ? chosen : undefined}
                className={cn(
                  OPTION,
                  closed ? "cursor-default" : "hover:bg-alpha-4",
                  closed && !chosen && "text-ink-faint"
                )}
                disabled={closed}
                onClick={() => answer(option)}
                type="button"
              >
                <span className="flex w-3 justify-center text-ink-faint tabular-nums">
                  {chosen ? (
                    <CheckIcon className="size-3 text-ink" weight="bold" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.recommended ? (
                  <span className="text-ink-faint text-xs">Recommended</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      {closed ? (
        <p className="border-border-subtle border-t px-3 py-2 text-ink-faint text-xs">
          {part.answer === null
            ? "Not answered"
            : `Answered by ${part.answer.by}`}
        </p>
      ) : null}
    </section>
  );
}
