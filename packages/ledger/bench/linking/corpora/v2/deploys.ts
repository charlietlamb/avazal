import { readFileSync } from "node:fs";
import { Schema } from "effect";

export const DeployRun = Schema.Struct({
  id: Schema.Number,
  workflow: Schema.String,
  event: Schema.String,
  conclusion: Schema.NullOr(Schema.String),
  head_sha: Schema.String,
  head_branch: Schema.String,
  created_at: Schema.String,
  display_title: Schema.String,
  actor: Schema.String,
});
export type DeployRun = typeof DeployRun.Type;

const WORKFLOWS = ["deploy-server", "deploy-web", "desktop-release"] as const;
const decode = Schema.decodeUnknownSync(Schema.parseJson(DeployRun));

export const loadDeploys = (): readonly DeployRun[] =>
  WORKFLOWS.flatMap((workflow) =>
    readFileSync(new URL(`raw/${workflow}.jsonl`, import.meta.url), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => decode(line))
  );
