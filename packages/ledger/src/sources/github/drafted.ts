import type { Origin } from "@avazal/triggers/github/github-event";
import type { Effect, ParseResult } from "effect";
import type { MappedEvent } from "../source-adapter";
import { isBot } from "./authored";
import type { Account } from "./github-payloads";

export type Draft = typeof MappedEvent.Encoded;

interface Reading {
  readonly body: unknown;
  readonly name: string;
  readonly origin: Origin;
}

export type Mapper = (
  reading: Reading
) => Effect.Effect<readonly Draft[], ParseResult.ParseError>;

export const drafted = (key: string, event: Draft["event"]): Draft => ({
  slot: key,
  eventKey: key,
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

export const actorKey = (actor: Account) =>
  `github:${isBot(actor) ? "bot" : "user"}:${actor.login}`;

export const firstLine = (message: string) => message.split("\n", 1)[0] ?? "";
