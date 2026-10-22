import type { AiSettings } from "@avazal/schema/mail-ai";
import { Switch } from "@avazal/ui/components/switch";
import { useMutation } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";

const TOGGLE_ID = "drafts-enabled";

export function DraftsToggle({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: (settings: AiSettings) => Promise<AiSettings>;
}) {
  const mutation = useMutation({
    mutationFn: update,
    meta: INLINE_ERRORS,
  });
  const checked = mutation.isPending
    ? mutation.variables.draftsEnabled
    : settings.draftsEnabled;
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 px-4 py-2">
      <div className="flex min-w-0 flex-col">
        <label
          className="text-ink-secondary text-label leading-5"
          htmlFor={TOGGLE_ID}
        >
          Write drafts for emails that need a reply
        </label>
        <span className="text-ink-faint text-xs leading-4">
          Drafts wait under the thread. Nothing sends until you press Send.
        </span>
        {mutation.isError ? (
          <span className="text-destructive text-xs leading-4" role="alert">
            Couldn't save. Try again.
          </span>
        ) : null}
      </div>
      <Switch
        checked={checked}
        id={TOGGLE_ID}
        onCheckedChange={(draftsEnabled) =>
          mutation.mutate({ ...settings, draftsEnabled })
        }
      />
    </div>
  );
}
