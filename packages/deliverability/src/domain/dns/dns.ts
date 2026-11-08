import type { Either } from "effect";
import type { DnsLookupFailed } from "../errors";

export type DnsRecordType = "txt" | "mx" | "a";

export interface Lookup {
  readonly host: string;
  readonly type: DnsRecordType;
}

export type DnsAnswer = Either.Either<readonly string[], DnsLookupFailed>;

export type DnsAnswers = ReadonlyMap<string, DnsAnswer>;

export const lookupKey = (lookup: Lookup) =>
  `${lookup.type}:${lookup.host.toLowerCase()}`;

export const answerOf = (answers: DnsAnswers, lookup: Lookup) =>
  answers.get(lookupKey(lookup));
