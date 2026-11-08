import { AI_INSTRUCTIONS_MAX } from "@avazal/schema/mail/ai";
import { Textarea } from "@avazal/ui/components/inputs/textarea";

const FIELD_ID = "draft-instructions";

export function InstructionsForm({
  failed,
  formId,
  onChange,
  onSubmit,
  value,
}: {
  readonly failed: boolean;
  readonly formId: string;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
  readonly value: string;
}) {
  return (
    <li>
      <form
        className="flex flex-col gap-2 px-4 pt-3 pb-4"
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="flex justify-between gap-4">
          <div className="flex min-w-0 flex-col">
            <label
              className="text-ink-secondary text-label leading-5"
              htmlFor={FIELD_ID}
            >
              Instructions
            </label>
            <span className="text-ink-faint text-xs leading-4">
              Tone, sign-off and things to avoid.
            </span>
          </div>
          <span className="shrink-0 self-start whitespace-nowrap text-ink-subtle text-xs tabular-nums leading-4">
            {`${value.length} / ${AI_INSTRUCTIONS_MAX}`}
          </span>
        </div>
        <Textarea
          aria-invalid={failed}
          className="rounded-control border-border bg-fill-fold px-2.5 text-ink-body text-label shadow-none placeholder:text-ink-subtle"
          id={FIELD_ID}
          maxLength={AI_INSTRUCTIONS_MAX}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Short and warm. First names only. Never promise a date without checking with me first."
          value={value}
        />
        {failed ? (
          <p className="text-destructive text-xs leading-4" role="alert">
            Couldn't save. Try again.
          </p>
        ) : null}
      </form>
    </li>
  );
}
