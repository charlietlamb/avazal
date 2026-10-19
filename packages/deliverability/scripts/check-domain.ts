import { Console, Effect } from "effect";
import type { DnsAnswer } from "../src/domain/dns";
import { lookupKey } from "../src/domain/dns";
import { domainChecks, pendingLookups } from "../src/domain/domain-checks";
import { DnsResolver } from "../src/ports/dns-resolver";
import { SystemDnsResolverLive } from "../src/services/system-dns-resolver";

const MAX_ROUNDS = 12;

const checkDomain = (domain: string) =>
  Effect.gen(function* () {
    const resolver = yield* DnsResolver;
    const answers = new Map<string, DnsAnswer>();
    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      const pending = pendingLookups(domain, answers);
      if (pending.length === 0) {
        break;
      }
      for (const lookup of pending) {
        answers.set(
          lookupKey(lookup),
          yield* Effect.either(resolver.resolve(lookup.type, lookup.host))
        );
      }
    }
    const mx = yield* Effect.either(resolver.resolve("mx", domain));
    yield* Console.log(
      `${domain} mx ${mx._tag === "Right" ? mx.right.join(",") || "none" : "failed"}`
    );
    for (const item of domainChecks(domain, answers)) {
      yield* Console.log(`${domain} ${item.id} ${item.state}: ${item.detail}`);
    }
  });

const domains = process.argv.slice(2);

await Effect.runPromise(
  Effect.forEach(domains, checkDomain, { discard: true }).pipe(
    Effect.provide(SystemDnsResolverLive)
  )
);
