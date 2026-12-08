import { isFinal } from "@avazal/harnesses/schema/run-state";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { QuestionPart as Question } from "@avazal/schema/agents/runs/transcript";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { useRunActions } from "@/agents/use-run-actions";
import { useAnswerKeys } from "@/components/agents/thread/use-answer-keys";

const OPTION =
  "flex h-9 w-full items-center gap-3 rounded-md px-2 text-left text-ink-body text-label outline-none";

const APPROVAL_OPTIONS = [
  { label: "Approve", recommended: false, decision: "approved" },
  { label: "Dismiss", recommended: false, decision: "dismissed" },
] as const;
type Option = Question["options"][number] | (typeof APPROVAL_OPTIONS)[number];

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
  const options = part.approval ? APPROVAL_OPTIONS : part.options;
  const answer = (option: Option) => {
    const decision = "decision" in option ? option.decision : undefined;
    actions.answer(part.id, option.label, decision).catch(() => undefined);
  };
  useAnswerKeys(options, !closed, answer);
  return (
    <section
      aria-label="Question"
      className="flex flex-col gap-2 rounded-lg bg-raised p-2 shadow-[inset_0_0_0_0.5px_var(--color-edge)]"
      data-question={part.id}
    >
      <header className="flex flex-col gap-1 px-2 pt-1.5">
        {closed ? null : (
          <p className="flex items-center gap-1.5 font-medium text-ink-muted text-xs">
            <span aria-hidden className="size-1.5 rounded-full bg-attention" />
            {HARNESS_INFO[run.harness].name} needs you
          </p>
        )}
        <h3 className="font-semibold text-ink text-label leading-5">
          {part.text}
        </h3>
        {part.approval && part.action ? (
          <pre className="whitespace-pre-wrap break-all text-ink-body text-xs">
            {part.action.tool} {JSON.stringify(part.action.input, null, 2)}
          </pre>
        ) : null}
      </header>
      <ul className="flex flex-col">
        {options.map((option, index) => {
          const chosen =
            "decision" in option
              ? part.answer?.decision === option.decision
              : part.answer?.text === option.label;
          return (
            <li key={option.label}>
              <button
                aria-pressed={answered ? chosen : undefined}
                className={cn(
                  OPTION,
                  FOCUS_RING,
                  closed ? "cursor-default" : "hover:bg-alpha-4",
                  closed && !chosen && "text-ink-faint"
                )}
                disabled={closed}
                onClick={() => answer(option)}
                type="button"
              >
                <span className="flex size-4.5 shrink-0 items-center justify-center rounded-sm bg-chip font-medium text-2xs text-ink-muted tabular-nums">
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
        <p className="px-2 pb-1 text-ink-faint text-xs">
          {part.answer === null
            ? "Not answered"
            : `Answered by ${part.answer.by}`}
        </p>
      ) : null}
    </section>
  );
}
