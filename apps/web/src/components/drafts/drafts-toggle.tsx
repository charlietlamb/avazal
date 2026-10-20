import type { AiSettings } from "@avazal/schema/mail-ai";
import { Switch } from "@avazal/ui/components/switch";
import { useMutation } from "@tanstack/react-query";
import { SettingsRow } from "@/components/settings/settings-row";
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
    <SettingsRow
      control={
        <Switch
          checked={checked}
          id={TOGGLE_ID}
          onCheckedChange={(draftsEnabled) =>
            mutation.mutate({ ...settings, draftsEnabled })
          }
        />
      }
      description={
        <>
          Drafts wait under the thread. Nothing is sent until you press Send.
          {mutation.isError ? (
            <span className="mt-1 block text-destructive" role="alert">
              Couldn't save. Try again.
            </span>
          ) : null}
        </>
      }
      htmlFor={TOGGLE_ID}
      title="Write drafts for emails that need a reply"
    />
  );
}
