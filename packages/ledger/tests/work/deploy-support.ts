import { Effect, Layer } from "effect";
import { InboxStoreLive } from "../../src/inbox/store/inbox-store-live";
import { Door } from "../../src/intake/door";
import { MapJob } from "../../src/intake/map-job";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { WorkDeriverLive } from "../../src/work/store/work-deriver-live";
import { githubSource, signedGithub } from "../support/test-github";
import { linkerServices, linkUp } from "../support/test-linker";
import { slackServices } from "../support/test-slack";
import { withStore } from "../support/test-store";
import { derive } from "./work-support";

export const deployLayer = withStore(
  Layer.mergeAll(
    linkerServices,
    InboxStoreLive,
    LinkStoreLive,
    WorkDeriverLive.pipe(Layer.provide(LinkModelLive))
  ).pipe(Layer.provideMerge(slackServices))
);

const REPO = "acme/app";
const repository = { full_name: REPO, name: "app" };
const DAN = { login: "dan", type: "User" };
const VERCEL = { login: "vercel[bot]", type: "Bot" };
const AT = "2026-12-01T10:00:00Z";

export const pull = (n: number) => `github:${REPO}/pull/${n}`;
export const commit = (sha: string) => `github:${REPO}/commit/${sha}`;
export const deployment = (id: number) => `github:${REPO}/deployments/${id}`;
export const shaOf = (n: number) => String(n).repeat(40).slice(0, 40);

export const commitUrl = (sha: string) =>
  `https://github.com/${REPO}/commit/${sha}`;
export const headOf = (n: number) => `head${n}`.padEnd(40, "0");

const pullRequest = (n: number, sha: string | null, body = "") => ({
  number: n,
  title: `Fix ${n}`,
  html_url: `https://github.com/${REPO}/pull/${n}`,
  state: sha === null ? "open" : "closed",
  body,
  draft: false,
  merged: sha !== null,
  created_at: AT,
  updated_at: AT,
  closed_at: sha === null ? null : AT,
  merged_at: sha === null ? null : AT,
  merge_commit_sha: sha,
  user: DAN,
  labels: [],
  requested_reviewers: [],
  head: { ref: `fix/${n}`, sha: headOf(n) },
  base: { ref: "main" },
});

export const opened = (n: number, body = "") => ({
  action: "opened",
  repository,
  sender: DAN,
  pull_request: pullRequest(n, null, body),
});

export const merged = (n: number, sha: string) => ({
  action: "closed",
  repository,
  sender: DAN,
  pull_request: pullRequest(n, sha),
});

export const deployed = (
  id: number,
  sha: string,
  state: string,
  environment = "Production"
) => ({
  repository,
  sender: VERCEL,
  deployment: {
    id,
    sha,
    ref: "main",
    environment,
    description: null,
    created_at: AT,
  },
  deployment_status: {
    state,
    environment,
    description: `Deployment ${state}`,
    target_url: `https://app-${id}.vercel.app`,
    created_at: AT,
  },
});

export const drain: Effect.Effect<void, never, MapJob> = Effect.flatMap(
  MapJob,
  (job) => job.runOnce
).pipe(
  Effect.orDie,
  Effect.flatMap((mapped) => (mapped === 0 ? Effect.void : drain))
);

export const githubOf = (org: string) =>
  Effect.map(githubSource(org), (source) => {
    const sent = { value: 0 };
    return (event: string, body: unknown) => {
      sent.value += 1;
      const guid = `0f1e2d3c-0000-4000-8000-${String(sent.value).padStart(12, "0")}`;
      return Effect.flatMap(Door, (door) =>
        door.receive(source, signedGithub(event, body, guid))
      ).pipe(Effect.zipRight(drain), Effect.orDie);
    };
  });

export const settle = (org: string) =>
  Effect.zipRight(linkUp(org), derive(org, 0));
