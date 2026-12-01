import { permits } from "@avazal/schema/access/org-permissions";
import {
  pickOf,
  type Trigger,
  type TriggerAgent,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/chat/chat";
import type {
  CanvasDirectory,
  CanvasEntry,
} from "@avazal/schema/chat/surfaces";
import {
  type UseQueryResult,
  useQueries,
  useQuery,
} from "@tanstack/react-query";
import { credentialsQuery } from "@/agents/agents-queries";
import {
  useWorkspaceChannels,
  useWorkspaceIds,
} from "@/chat/channels/use-workspace-channels";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { peopleDirectoryQuery } from "@/chat/directory/directory-queries";
import { canvasDirectoryQuery } from "@/chat/surfaces/surfaces-queries";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { browserTimeZone } from "@/lib/browser-time-zone";
import {
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/api/settings-queries";
import { scheduleZone } from "@/triggers/schedule-zone";
import { shownAgent } from "@/triggers/shown-agent";
import { triggerFields } from "@/triggers/trigger-fields";
import { routeNames } from "@/triggers/trigger-routes";

const NO_PEOPLE: readonly Member[] = [];

const NO_LISTS: readonly CanvasEntry[] = [];

const listsOf = (directories: readonly UseQueryResult<CanvasDirectory>[]) =>
  directories.length === 0
    ? NO_LISTS
    : directories.flatMap(
        ({ data }) => data?.canvases.filter(({ kind }) => kind === "list") ?? []
      );

const peopleOf = (directories: readonly UseQueryResult<readonly Member[]>[]) =>
  directories.length === 0
    ? NO_PEOPLE
    : directories.flatMap(({ data }) => data ?? []);

export function useTriggerMeta() {
  const credentialList = useQuery(credentialsQuery());
  const credentials = credentialList.data ?? [];
  const organization = useQuery(fullOrganizationQuery).data;
  const settingsQuery = useQuery(organizationSettingsQuery);
  const settings = settingsQuery.data;
  const userId = useSessionUser()?.id ?? null;
  const admin =
    settings !== undefined && permits(settings.role, { agent: ["manage"] });
  const harnessOf = (agent: TriggerAgent | null) =>
    credentials.find(({ id }) => id === pickOf(agent)?.connectionId)?.harness ??
    null;
  return {
    admin,
    canEdit: ({ ownerId, scope }: Pick<Trigger, "ownerId" | "scope">) =>
      scope === "team" ? admin : ownerId === userId,
    credentials,
    harnessOf,
    shownOf: (agent: TriggerAgent | null) => shownAgent(agent, harnessOf),
    ownerOf: (ownerId: string) =>
      organization?.members.find((member) => member.userId === ownerId)?.user ??
      null,
    loading: credentialList.isPending || settingsQuery.isPending,
    zoneOf: (ownerId: string | null) =>
      scheduleZone(ownerId, userId, browserTimeZone()),
  };
}

export type TriggerMeta = ReturnType<typeof useTriggerMeta>;

export function useTriggerFields(scope: TriggerScope) {
  const workspaceIds = useWorkspaceIds();
  const { channels } = useWorkspaceChannels();
  const backend = useDirectoryBackend();
  const people = useQueries({
    queries: workspaceIds.map((id) => peopleDirectoryQuery(backend, id)),
    combine: peopleOf,
  });
  const lists = useQueries({
    queries: workspaceIds.map((id) => canvasDirectoryQuery(id)),
    combine: listsOf,
  });
  const fields = triggerFields({ channels, lists, people, scope });
  return {
    channels,
    lists,
    people,
    fields,
    byId: new Map(fields.map((field) => [field.id, field])),
    names: routeNames(channels, lists, scope),
  };
}
