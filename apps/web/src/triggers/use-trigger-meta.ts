import { permits } from "@avazal/schema/access/org-permissions";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import type {
  Trigger,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/chat/chat";
import { useQuery } from "@tanstack/react-query";
import { credentialsQuery } from "@/agents/agents-queries";
import { useWorkspaceChannels } from "@/chat/channels/use-workspace-channels";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { peopleDirectoryQuery } from "@/chat/directory/directory-queries";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import {
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/api/settings-queries";
import { triggerFields } from "@/triggers/trigger-fields";

const NO_PEOPLE: readonly Member[] = [];

export function useTriggerMeta() {
  const credentialList = useQuery(credentialsQuery());
  const credentials = credentialList.data ?? [];
  const organization = useQuery(fullOrganizationQuery).data;
  const settingsQuery = useQuery(organizationSettingsQuery);
  const settings = settingsQuery.data;
  const userId = useSessionUser()?.id ?? null;
  const admin =
    settings !== undefined && permits(settings.role, { agent: ["manage"] });
  return {
    admin,
    canEdit: ({ ownerId, scope }: Pick<Trigger, "ownerId" | "scope">) =>
      scope === "team" ? admin : ownerId === userId,
    credentials,
    harnessOf: (pick: AgentPick | null) =>
      credentials.find(({ id }) => id === pick?.connectionId)?.harness ?? null,
    ownerOf: (ownerId: string) =>
      organization?.members.find((member) => member.userId === ownerId)?.user ??
      null,
    loading: credentialList.isPending || settingsQuery.isPending,
  };
}

export type TriggerMeta = ReturnType<typeof useTriggerMeta>;

export function useTriggerFields(scope: TriggerScope) {
  const { channels, workspaceId } = useWorkspaceChannels();
  const people =
    useQuery(peopleDirectoryQuery(useDirectoryBackend(), workspaceId)).data ??
    NO_PEOPLE;
  const fields = triggerFields({ channels, people, scope });
  return {
    channels,
    people,
    fields,
    byId: new Map(fields.map((field) => [field.id, field])),
  };
}
