import { Context, Effect, Layer } from "effect";
import type { DnsRecordType } from "../domain/dns";
import { DnsLookupFailed } from "../domain/errors";

export interface DnsResolverShape {
  readonly resolve: (
    type: DnsRecordType,
    host: string
  ) => Effect.Effect<readonly string[], DnsLookupFailed>;
}

export class DnsResolver extends Context.Tag(
  "@avazal/deliverability/DnsResolver"
)<DnsResolver, DnsResolverShape>() {}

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
