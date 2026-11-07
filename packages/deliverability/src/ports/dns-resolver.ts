import { Context, type Effect } from "effect";
import type { DnsRecordType } from "../domain/dns/dns";
import type { DnsLookupFailed } from "../domain/errors";

export interface DnsResolverShape {
  readonly resolve: (
    type: DnsRecordType,
    host: string
  ) => Effect.Effect<readonly string[], DnsLookupFailed>;
}

export class DnsResolver extends Context.Tag(
  "@avazal/deliverability/DnsResolver"
)<DnsResolver, DnsResolverShape>() {}
