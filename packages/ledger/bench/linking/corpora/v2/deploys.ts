import { readFileSync } from "node:fs";
import { Schema } from "effect";
import { type V2Split, windowOf } from "./spec";

export const DeployRun = Schema.Struct({
  id: Schema.Number,
  workflow: Schema.String,
  event: Schema.String,
  conclusion: Schema.NullOr(Schema.String),
  head_sha: Schema.String,
  head_branch: Schema.String,
  created_at: Schema.String,
  completed_at: Schema.NullOr(Schema.String),
  display_title: Schema.String,
  actor: Schema.String,
});
export type DeployRun = typeof DeployRun.Type;
export type CompletedRun = DeployRun & { readonly completed_at: string };

const WORKFLOWS = ["deploy-server", "deploy-web", "desktop-release"] as const;
const decode = Schema.decodeUnknownSync(Schema.parseJson(DeployRun));

export const loadDeploys = (): readonly DeployRun[] =>
  WORKFLOWS.flatMap((workflow) =>
    readFileSync(new URL(`raw/${workflow}.jsonl`, import.meta.url), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => decode(line))
  );

const completed = (run: DeployRun): run is CompletedRun =>
  run.completed_at !== null;

export const completedDeploys = () => loadDeploys().filter(completed);

export const unfinishedDeploys = (split: V2Split) =>
  loadDeploys().filter(
    (run) => !completed(run) && windowOf(run.created_at) === split
  ).length;
