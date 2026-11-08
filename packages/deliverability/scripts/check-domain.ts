import { Console, Effect } from "effect";
import { domainChecks } from "../src/domain/health/domain-checks";
import { DnsResolver } from "../src/ports/dns-resolver";
import { gatherAnswers } from "../src/services/dns/dns-answers";
import { SystemDnsResolverLive } from "../src/services/dns/system-dns-resolver";

const checkDomain = (domain: string) =>
  Effect.gen(function* () {
    const resolver = yield* DnsResolver;
    const answers = yield* gatherAnswers(domain);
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
