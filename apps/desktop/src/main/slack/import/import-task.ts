import type { ExternalId } from "@avazal/schema/chat/ids";
import { Data, type Deferred, type Option } from "effect";

export const FOCUS = 0;
export const HOT = 1;
export const FORWARD = 2;

interface TaskTarget {
  readonly conversationId: ExternalId;
  readonly workspaceId: string;
}

export type ImportTask = Data.TaggedEnum<{
  History: TaskTarget;
  Forward: TaskTarget;
  Thread: TaskTarget & {
    readonly cursor: Option.Option<string>;
    readonly rootId: string;
  };
}>;

export const ImportTask = Data.taggedEnum<ImportTask>();

export interface JobInput {
  readonly background: boolean;
  readonly done?: Deferred.Deferred<void>;
  readonly rank: number;
  readonly task: ImportTask;
}

export interface ImportJob {
  readonly background: boolean;
  readonly done: Option.Option<Deferred.Deferred<void>>;
  readonly rank: number;
  readonly seq: number;
  readonly task: ImportTask;
}

export const keyOf = (task: ImportTask) => {
  const target = `${task.workspaceId}:${task.conversationId}`;
  return task._tag === "Thread"
    ? `${task._tag}:${target}:${task.rootId}`
    : `${task._tag}:${target}`;
};

export const claims = (job: Pick<JobInput, "rank">) => job.rank !== FOCUS;
