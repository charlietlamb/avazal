import type { Effect, ParseResult } from "effect";
import type { MappedEvent } from "../source-adapter";
import { isBot } from "./authored";
import type { ContainedPulls } from "./contained-pulls";
import type { Account } from "./github-payloads";

const SLOT_MAX = 200;
const EVENT_KEY_MAX = 300;

export type Draft = typeof MappedEvent.Encoded;

interface Reading {
  readonly body: unknown;
  readonly containedPulls: ContainedPulls;
}

export type Mapper = (
  reading: Reading
) => Effect.Effect<readonly Draft[], ParseResult.ParseError>;

export const drafted = (key: string, event: Draft["event"]): Draft => ({
  slot: key.slice(-SLOT_MAX),
  eventKey: key.slice(-EVENT_KEY_MAX),
  refTier: "verified",
  event,
});

export const occurred = (at: string | null | undefined) =>
  at ? { occurredAt: at } : {};

export const pullSubject = (repo: string, number: number) =>
  `github:${repo}/pull/${number}`;

export const issueSubject = (repo: string, number: number) =>
  `github:${repo}/issues/${number}`;

export const commitSubject = (repo: string, sha: string) =>
  `github:${repo}/commit/${sha}`;

export const deploymentSubject = (repo: string, id: number) =>
  `github:${repo}/deployments/${id}`;

export const checkSuiteSubject = (repo: string, id: number) =>
  `github:${repo}/check_suite/${id}`;

export const checkRunSubject = (repo: string, id: number) =>
  `github:${repo}/check_run/${id}`;

export const checkRefs = (
  repo: string,
  sha: string,
  pulls: readonly { readonly number: number }[] = []
) =>
  pulls.length === 1
    ? pulls.map(({ number }) => ({
        to: pullSubject(repo, number),
        rel: "child_of",
      }))
    : [{ to: commitSubject(repo, sha), rel: "checks" }];

export const actorKey = (actor: Account) =>
  `github:${isBot(actor) ? "bot" : "user"}:${actor.login}`;

export const firstLine = (message: string) => message.split("\n", 1)[0] ?? "";
