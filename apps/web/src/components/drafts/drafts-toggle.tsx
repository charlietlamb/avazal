import type { AiSettings } from "@avazal/schema/mail-ai";
import { Switch } from "@avazal/ui/components/switch";
import { useMutation } from "@tanstack/react-query";

const TOGGLE_ID = "drafts-enabled";

export function DraftsToggle({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: (settings: AiSettings) => Promise<AiSettings>;
}) {
  const mutation = useMutation({ mutationFn: update });
  const checked = mutation.isPending
    ? mutation.variables.draftsEnabled
    : settings.draftsEnabled;
  return (
    <div className="flex items-start justify-between gap-6 p-5">
      <div className="flex flex-col gap-1">
        <label
          className="font-medium text-[13px] text-ink leading-4"
          htmlFor={TOGGLE_ID}
        >
          Write drafts for emails that need a reply
        </label>
        <p className="text-[13px] text-ink-muted leading-5">
          Drafts wait under the thread. Nothing is sent until you press Send.
        </p>
        {mutation.isError ? (
          <p className="text-destructive text-xs" role="alert">
            Couldn't save. Try again.
          </p>
        ) : null}
      </div>
      <Switch
        checked={checked}
        className="mt-px"
        id={TOGGLE_ID}
        onCheckedChange={(draftsEnabled) =>
          mutation.mutate({ ...settings, draftsEnabled })
        }
      />
    </div>
  );
}
