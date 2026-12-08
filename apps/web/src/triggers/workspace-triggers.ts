import { permits } from "@avazal/schema/access/org-permissions";
import type { Member } from "@avazal/schema/chat/chat";
import type {
  CanvasDirectory,
  CanvasEntry,
} from "@avazal/schema/chat/surfaces";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import {
  type GithubRepositoryId,
  IssueEvent,
  PullRequestEvent,
} from "@avazal/triggers/schema/github-when";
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
import {
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/api/settings-queries";
import { githubRepositoriesQuery } from "@/tasks/api/github-connection";
import type { GithubEvents } from "@/triggers/github-events";
import { draftOf } from "@/triggers/trigger-draft";
import { AGENT_RUN_WORDS } from "@/triggers/trigger-runs";
import { workspaceTriggersApi } from "@/triggers/triggers-api";
import {
  type TriggerAccess,
  type TriggerPlaces,
  type TriggersBackend,
  triggerPaths,
} from "@/triggers/triggers-backend";
import type { WhenOption } from "@/triggers/use-when-options";

const NO_PEOPLE: readonly Member[] = [];

const NO_LISTS: readonly CanvasEntry[] = [];

const NO_REPOSITORIES: readonly WhenOption<GithubRepositoryId>[] = [];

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

function useWorkspaceAccess(): TriggerAccess {
  const credentials = useQuery(credentialsQuery());
  const organization = useQuery(fullOrganizationQuery).data;
  const settings = useQuery(organizationSettingsQuery);
  return {
    admin:
      settings.data !== undefined &&
      permits(settings.data.role, { agent: ["manage"] }),
    credentials: credentials.data ?? [],
    loading: credentials.isPending || settings.isPending,
    ownerOf: (userId) =>
      organization?.members.find((member) => member.userId === userId)?.user ??
      null,
    userId: useSessionUser()?.id ?? null,
  };
}

function useWorkspacePlaces(): TriggerPlaces {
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
  return { channels, lists, people };
}

const useWorkspaceRepositories = () =>
  useQuery({
    ...githubRepositoriesQuery,
    select: (choices): readonly WhenOption<GithubRepositoryId>[] =>
      choices.map(({ id, name }) => ({ id, label: name })),
  }).data ?? NO_REPOSITORIES;

const WORKSPACE_GITHUB: GithubEvents = {
  conditions: new Set(["repositories", "branches", "bots"]),
  deployments: [],
  issues: IssueEvent.literals,
  pullRequests: PullRequestEvent.literals,
};

export const workspaceTriggers: TriggersBackend = {
  api: workspaceTriggersApi,
  copy: {
    compose: "Summarise each merged pull request in #shipped…",
    noRuns: "No runs yet. Run it now from the menu to see it work.",
    prompt:
      "What should the agent do? Type # or @ to pick a channel, person, agent or list",
    promptLabel: "Prompt",
  },
  draftOf,
  features: new Set([
    "agents",
    "fits",
    "mentions",
    "routes",
    "schedule",
    "slack",
    "team",
  ]),
  githubEvents: WORKSPACE_GITHUB,
  key: "workspace",
  layout: "inline",
  paths: triggerPaths(WORKSPACE_PATHS.triggers),
  runLink: ({ id }) => ({
    label: "Open agent run",
    to: { search: { run: id }, to: "/w/agents" },
  }),
  runWords: AGENT_RUN_WORDS,
  useAccess: useWorkspaceAccess,
  usePlaces: useWorkspacePlaces,
  useRepositories: useWorkspaceRepositories,
};
