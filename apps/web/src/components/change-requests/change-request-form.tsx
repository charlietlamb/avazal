import {
  CHANGE_REQUEST_MAX_LENGTH,
  CHANGE_REQUEST_MIN_LENGTH,
} from "@avazal/schema/change-requests";
import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { GitPullRequestIcon } from "@phosphor-icons/react";
import { changeRequestErrorText } from "@/change-requests/change-request-error";
import type { useStartChangeRequest } from "@/change-requests/use-start-change-request";

const ready = (prompt: string) =>
  prompt.trim().length >= CHANGE_REQUEST_MIN_LENGTH;

export function ChangeRequestForm({
  start,
}: {
  readonly start: ReturnType<typeof useStartChangeRequest>;
}) {
  const form = useAppForm({
    defaultValues: { prompt: "" },
    onSubmit: ({ value, formApi }) => {
      if (ready(value.prompt) && !start.isPending) {
        start.mutate(value.prompt.trim(), { onSuccess: () => formApi.reset() });
      }
    },
  });
  return (
    <form
      className="flex flex-col gap-3.5 px-3.5 pt-3.5 pb-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.Field name="prompt">
        {(field) => (
          <textarea
            aria-label="Change request"
            autoFocus
            className="field-sizing-content max-h-60 min-h-21 w-full resize-none bg-transparent text-ink text-sm leading-5.25 outline-none placeholder:text-ink-faint"
            maxLength={CHANGE_REQUEST_MAX_LENGTH}
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Describe a change to Avazal…"
            value={field.state.value}
          />
        )}
      </form.Field>
      {start.isError ? (
        <p className="text-destructive text-xs leading-4" role="alert">
          {changeRequestErrorText(start.error)}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <GitPullRequestIcon className="size-3.25 shrink-0 text-ink-faint" />
        <span className="min-w-0 flex-1 truncate text-ink-muted text-xs">
          Opens a pull request on avazal/core
        </span>
        <form.Subscribe selector={(state) => ready(state.values.prompt)}>
          {(filled) => (
            <Button
              className="gap-1.5"
              disabled={!filled || start.isPending}
              size="mail"
              type="submit"
              variant="brand"
            >
              {start.isPending ? "Sending…" : "Send"}
              <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
