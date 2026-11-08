import { Effect, Layer } from "effect";
import type { DnsRecordType } from "../domain/dns/dns";
import { DnsLookupFailed } from "../domain/errors";
import { DnsResolver } from "./dns-resolver";

export const ANY_HOST = "*";

export type DnsRecords = Readonly<
  Partial<Record<DnsRecordType, Readonly<Record<string, readonly string[]>>>>
>;

export const TestDnsResolver = (
  records: DnsRecords,
  failing: readonly string[] = []
) =>
  Layer.succeed(
    DnsResolver,
    DnsResolver.of({
      resolve: (type, host) =>
        failing.includes(host.toLowerCase())
          ? Effect.fail(new DnsLookupFailed({ host, reason: "ETIMEOUT" }))
          : Effect.succeed(
              records[type]?.[host.toLowerCase()] ??
                records[type]?.[ANY_HOST] ??
                []
            ),
    })
  );
