import { Schema } from "effect";
import {
  EvidenceField,
  LinkAssertion,
  type LinkEvidence,
} from "../../schema/link";
import type { Evidence, Found } from "./extraction";

const MAX_EVIDENCE = 20;

const isQuotable = Schema.is(EvidenceField);

const storedEvidence = (item: Evidence): typeof LinkEvidence.Encoded =>
  isQuotable(item.path) && item.span !== undefined
    ? { eventId: item.eventId, field: item.path, span: item.span }
    : { eventId: item.eventId };

export const assertionOf = (found: Found, linkerVersion: string) =>
  Schema.decodeUnknown(LinkAssertion)({
    from: found.from,
    to: found.to,
    rel: found.rel,
    op: "assert",
    tier: found.tier,
    confidence: 1,
    method: found.rule.method,
    linkerVersion,
    evidence: [
      ...new Map(
        found.evidence
          .map(storedEvidence)
          .map((item) => [JSON.stringify(item), item] as const)
      ).values(),
    ].slice(0, MAX_EVIDENCE),
  });
