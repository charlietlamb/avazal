import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import type { GithubRepositoryId } from "@avazal/triggers/schema/github-when";
import { createContext, use } from "react";
import type { FileRouteTypes } from "@/routeTree.gen";
import type { TriggerValues } from "@/triggers/trigger-draft";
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
  | "chain"
  | "fits"
  | "routes"
  | "schedule"
  | "slack"
  | "team";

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
  readonly draftOf: (values: TriggerValues) => TriggerDraft | null;
  readonly features: ReadonlySet<TriggerFeature>;
  readonly key: string;
  readonly paths: TriggerPaths<TriggersRoot>;
  readonly useAccess: () => TriggerAccess;
  readonly usePlaces: () => TriggerPlaces;
  readonly useRepositories: () => readonly WhenOption<GithubRepositoryId>[];
}

export const TriggersBackendContext = createContext<TriggersBackend | null>(
  null
);

export const useTriggersBackend = () => {
  const backend = use(TriggersBackendContext);
  if (backend === null) {
    throw new Error("Trigger screens need a TriggersBackendContext provider.");
  }
  return backend;
};

export const useTriggerFeature = (feature: TriggerFeature) =>
  useTriggersBackend().features.has(feature);
