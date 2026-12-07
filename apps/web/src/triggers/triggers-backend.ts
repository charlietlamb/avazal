import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import type { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import type { GithubRepositoryId } from "@avazal/triggers/schema/github-when";
import { createContext, use } from "react";
import type { TriggersApi } from "@/triggers/triggers-api";
import type { WhenOption } from "@/triggers/use-when-options";
import { workspaceTriggers } from "@/triggers/workspace-triggers";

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

type TriggersRoot = typeof WORKSPACE_PATHS.triggers | "/triggers";

interface TriggerPaths {
  readonly list: TriggersRoot;
  readonly trigger: `${TriggersRoot}/$triggerId`;
}

export interface TriggersBackend {
  readonly api: TriggersApi;
  readonly key: string;
  readonly paths: TriggerPaths;
  readonly useAccess: () => TriggerAccess;
  readonly usePlaces: () => TriggerPlaces;
  readonly useRepositories: () => readonly WhenOption<GithubRepositoryId>[];
}

export const TriggersBackendContext =
  createContext<TriggersBackend>(workspaceTriggers);

export const useTriggersBackend = () => use(TriggersBackendContext);
