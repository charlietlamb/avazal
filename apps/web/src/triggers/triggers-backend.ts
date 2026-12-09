import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import type { GithubRepositoryId } from "@avazal/triggers/schema/github-when";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import type { LinkOptions } from "@tanstack/react-router";
import { createContext, use } from "react";
import type { FileRouteTypes } from "@/routeTree.gen";
import type { GithubEvents } from "@/triggers/github-events";
import type { LedgerCatalog } from "@/triggers/ledger-catalog";
import type { TriggerValues } from "@/triggers/trigger-draft";
import type { TriggerDraft } from "@/triggers/trigger-model";
import type { RunWords } from "@/triggers/trigger-runs";
import type { TriggersApi } from "@/triggers/triggers-api";
import type { WhenOption } from "@/triggers/use-when-options";

export interface TriggerAccess {
  readonly admin: boolean;
  readonly credentials: readonly Connection[];
  readonly loading: boolean;
  readonly ownerOf: (userId: string) => { readonly name: string } | null;
  readonly userId: string | null;
}

export interface TriggerPlaces {
  readonly channels: readonly Conversation[];
  readonly lists: readonly CanvasEntry[];
  readonly people: readonly Member[];
}

export type TriggerFeature =
  | "agents"
  | "fits"
  | "mentions"
  | "routes"
  | "schedule"
  | "slack"
  | "team";

interface TriggerCopy {
  readonly compose: string;
  readonly noRuns: string;
  readonly prompt: string;
  readonly promptLabel: string;
}

export type RunLink = { readonly label: string } & (
  | { readonly to: LinkOptions }
  | { readonly href: string }
);

type RoutePath = FileRouteTypes["to"];

type TriggersRoot = {
  [Path in RoutePath]: `${Path}/$triggerId` extends RoutePath ? Path : never;
}[RoutePath];

interface TriggerPaths<Root extends TriggersRoot> {
  readonly list: Root;
  readonly trigger: `${Root}/$triggerId`;
}

export const triggerPaths = <Root extends TriggersRoot>(
  list: Root
): TriggerPaths<Root> => ({ list, trigger: `${list}/$triggerId` });

export interface TriggersBackend {
  readonly api: TriggersApi;
  readonly copy: TriggerCopy;
  readonly draftOf: (values: TriggerValues) => TriggerDraft | null;
  readonly features: ReadonlySet<TriggerFeature>;
  readonly githubEvents: GithubEvents;
  readonly key: string;
  readonly layout: "dialog" | "inline";
  readonly ledgerCatalog?: LedgerCatalog | null;
  readonly paths: TriggerPaths<TriggersRoot>;
  readonly runLink: (run: RunView) => RunLink | null;
  readonly runWords: RunWords;
  readonly useAccess: () => TriggerAccess;
  readonly usePlaces: (scope: TriggerScope) => TriggerPlaces;
  readonly useRepositories: () => readonly WhenOption<GithubRepositoryId>[];
  readonly useWhenChannels?: (scope: TriggerScope) => readonly WhenOption[];
}

export const TriggersBackendContext = createContext<TriggersBackend | null>(
  null
);

export const useTriggersBackend = () => {
  const backend = use(TriggersBackendContext);
  if (backend === null) {
    throw new MissingProvider({
      provider: "TriggersBackendContext",
      message: "Trigger screens need a TriggersBackendContext provider.",
    });
  }
  return backend;
};

export const useTriggerFeature = (feature: TriggerFeature) =>
  useTriggersBackend().features.has(feature);
