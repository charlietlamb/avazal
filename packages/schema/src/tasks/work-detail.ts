import { Schema } from "effect";
import { Task, TaskSource } from "./tasks";
import { MergeRule } from "./work";
import { WorkCompletionStatus } from "./work-completion";
import { WorkDevelopmentDetail } from "./work-development";
import { WorkDocument } from "./work-documents";

export const WorkItemDetail = Schema.Struct({
  source: TaskSource.pick("ref", "fields", "members", "capabilities"),
  task: Task,
  development: WorkDevelopmentDetail,
  documents: Schema.Array(WorkDocument),
  completion: WorkCompletionStatus,
  automation: MergeRule,
});
export type WorkItemDetail = typeof WorkItemDetail.Type;
