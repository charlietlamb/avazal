import { CHANGE_REQUEST_MAX_LENGTH } from "@avazal/schema/change-requests";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFailure } from "@avazal/ui/components/dialog-frame/dialog-failure";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { KbdChord } from "@avazal/ui/components/kbd";
import { GitPullRequestIcon } from "@phosphor-icons/react";
import type { Ref } from "react";
import { changeRequestErrorReason } from "@/change-requests/change-request-error";
import {
  type ChangeRequestFormApi,
  promptReady,
} from "@/change-requests/use-change-request-form";
import type { useStartChangeRequest } from "@/change-requests/use-start-change-request";
import { submitOnModEnter } from "@/lib/input/modifier-keys";

const noteOf = (prompt: string) =>
  prompt.trim() === "" || promptReady(prompt)
    ? "Opens a pull request for review"
    : "Add a bit more detail";

export function ChangeRequestForm({
  form,
  ref,
  start,
}: {
  readonly form: ChangeRequestFormApi;
  readonly ref: Ref<HTMLFormElement>;
  readonly start: ReturnType<typeof useStartChangeRequest>;
}) {
  return (
    <form
      className="flex flex-col gap-3 px-3.5 pt-3 pb-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
      ref={ref}
    >
      <div className="flex flex-col gap-2">
        <h2 className="flex h-5 items-center gap-1.5 font-medium text-ink-secondary text-label">
          <GitPullRequestIcon className="size-3.5 shrink-0 text-icon" />
          Request a change
        </h2>
        <form.Field name="prompt">
          {(field) => (
            <Textarea
              aria-label="Change request"
              autoFocus
              className="max-h-60 min-h-16 text-ink text-sm leading-5.25 placeholder:text-ink-faint read-only:text-ink-muted"
              maxLength={CHANGE_REQUEST_MAX_LENGTH}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              onKeyDown={submitOnModEnter}
              placeholder="Describe the change you want…"
              readOnly={start.isPending}
              value={field.state.value}
              variant="composer"
            />
          )}
        </form.Field>
      </div>
      {start.isError ? (
        <DialogFailure
          reason={changeRequestErrorReason(start.error)}
          title="Couldn’t send your request"
        />
      ) : null}
      <form.Subscribe selector={(state) => state.values.prompt}>
        {(prompt) => (
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-ink-muted text-xs">
              {noteOf(prompt)}
            </span>
            <Button
              className="gap-1.5 pr-2"
              disabled={!promptReady(prompt) || start.isPending}
              size="mail"
              type="submit"
              variant="brand"
            >
              {start.isPending ? (
                <>
                  <RingSpinner size={12} strokeWidth={1.75} />
                  Sending…
                </>
              ) : (
                <>
                  Send
                  <KbdChord
                    aria-hidden
                    keys="mod+enter"
                    variant="brand-label"
                  />
                </>
              )}
            </Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  );
}
