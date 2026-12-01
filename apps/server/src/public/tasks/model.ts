import type { UndoToken } from "@avazal/schema/agents/runs/events";
import type { EffectRejected } from "@avazal/schema/ambient/effects";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { InvalidId, Unsupported } from "@avazal/schema/public/errors";
import type { Target } from "@avazal/schema/public/ids";
import type { TaskPerson, TaskWork } from "@avazal/schema/public/tasks";
import type { TaskComments } from "@avazal/schema/tasks/comments";
import type {
  FieldValue,
  Task,
  TaskField,
  TaskValueUpdate,
} from "@avazal/schema/tasks/tasks";
import type { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import type { CurrentMember } from "@avazal/schema/principal";
import type { HttpServerRequest } from "@effect/platform";
import type { Effect } from "effect";
import type { InternalApi, InternalClient } from "../internal-api";
import type { Relayed } from "./relay";

type Env = AmbientEffects | CurrentMember | HttpServerRequest.HttpServerRequest | InternalApi;
type Run<A, E = Failure> = Effect.Effect<A, E, Env>;

export type Failure = Relayed | InvalidId | Unsupported;

export type Development = string | { readonly pullId: string } | null;

export interface ListInfo {
  readonly fields: readonly TaskField[];
  readonly id: string;
  readonly members: readonly TaskPerson[];
  readonly source: "slack" | "linear";
  readonly title: string;
  readonly url: string | null;
}

export interface TaskRow {
  readonly id: string;
  readonly list: ListInfo;
  readonly task: Task;
  readonly url: string | null;
}

export interface NewTask {
  readonly about?: string | undefined;
  readonly info: ListInfo;
  readonly title: string;
  readonly values: Readonly<Record<string, FieldValue>>;
}

export interface WorkHandle {
  readonly detail: Effect.Effect<TaskWork, Failure>;
  readonly develop: (change: Development) => Run<void, Failure>;
  readonly setArchived: (archived: boolean) => Run<void, Failure>;
  readonly setMergeRule: (enabled: boolean) => Run<void, Failure>;
}

export interface ListHandle {
  readonly create: (
    request: NewTask
  ) => Run<
    { readonly row: TaskRow; readonly undo?: UndoToken },
    Failure | EffectRejected
  >;
  readonly info: Effect.Effect<ListInfo, Failure>;
  readonly read: Run<
    { readonly info: ListInfo; readonly rows: readonly TaskRow[] },
    Failure
  >;
}

export interface TaskHandle {
  readonly comment: (content: RichText) => Effect.Effect<ChatMessage, Failure>;
  readonly comments: (
    api: InternalClient,
    cursor: string | undefined
  ) => Effect.Effect<TaskComments, unknown>;
  readonly delete: Run<void>;
  readonly read: Run<TaskRow, Failure>;
  readonly update: (
    updates: readonly TaskValueUpdate[]
  ) => Run<void, Failure>;
  readonly work: (row: TaskRow) => WorkHandle | null;
}

export interface ListFilter {
  readonly account?: ChatWorkspaceId | undefined;
  readonly conversation?: string | undefined;
}

export interface TaskProvider {
  readonly list: (target: Target) => ListHandle;
  readonly lists: (
    filter: ListFilter
  ) => Run<readonly ListInfo[], Failure>;
  readonly mine: (
    account: ChatWorkspaceId | undefined
  ) => Run<readonly TaskRow[], Failure>;
  readonly source: "slack" | "linear";
  readonly task: (target: Target) => TaskHandle;
}
