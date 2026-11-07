import type { AiSettings } from "@avazal/schema/mail/ai";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { useMutation } from "@tanstack/react-query";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import {
  AI_SETTINGS_SCOPE,
  type DraftSettingsActions,
} from "@/drafts/draft-settings-state";
import { INLINE_ERRORS } from "@/errors/error-policy";

const TOGGLE_ID = "drafts-enabled";

export function DraftsToggle({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: DraftSettingsActions["update"];
}) {
  const mutation = useMutation({
    mutationFn: (draftsEnabled: boolean) => update({ draftsEnabled }),
    meta: INLINE_ERRORS,
    scope: AI_SETTINGS_SCOPE,
  });
  const checked = mutation.isPending
    ? mutation.variables
    : settings.draftsEnabled;
  return (
    <List.Row className="min-h-14 gap-4">
      <List.Content>
        <List.Title>
          <label htmlFor={TOGGLE_ID}>
            Write drafts for emails that need a reply
          </label>
        </List.Title>
        <List.Description>
          Drafts wait under the thread. Nothing sends until you press Send.
        </List.Description>
        {mutation.isError ? (
          <span className="text-destructive text-xs leading-4" role="alert">
            Couldn't save. Try again.
          </span>
        ) : null}
      </List.Content>
      <SettingsLane kind="control">
        <Switch
          checked={checked}
          id={TOGGLE_ID}
          onCheckedChange={(draftsEnabled) => mutation.mutate(draftsEnabled)}
        />
      </SettingsLane>
    </List.Row>
  );
}
