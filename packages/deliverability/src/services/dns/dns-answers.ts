import { Effect } from "effect";
import {
  type DnsAnswer,
  type DnsAnswers,
  lookupKey,
} from "../../domain/dns/dns";
import { pendingLookups } from "../../domain/health/domain-checks";
import { DnsResolver } from "../../ports/dns-resolver";

const MAX_LOOKUP_ROUNDS = 12;
const LOOKUP_CONCURRENCY = 8;

export const gatherAnswers = Effect.fn("DnsAnswers.gather")(function* (
  domain: string
) {
  const resolver = yield* DnsResolver;
  const answers = new Map<string, DnsAnswer>();
  for (let round = 0; round < MAX_LOOKUP_ROUNDS; round += 1) {
    const pending = pendingLookups(domain, answers);
    if (pending.length === 0) {
      break;
    }
    const results = yield* Effect.forEach(
      pending,
      (lookup) =>
        resolver.resolve(lookup.type, lookup.host).pipe(
          Effect.either,
          Effect.map((answer) => [lookupKey(lookup), answer] as const)
        ),
      { concurrency: LOOKUP_CONCURRENCY }
    );
    for (const [key, answer] of results) {
      answers.set(key, answer);
    }
  }
  return answers satisfies DnsAnswers;
});
