import { indexTerms } from "@avazal/crypto/blind/blind-index";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { DateTime, Effect, Schema } from "effect";
import { envelopeLinkOf, relationClass } from "../links/model/seed-model";
import { EventInput } from "../schema/envelope";
import type { RelationClass } from "../schema/relation";
import type { AppendItem, DeliveryLease, RefTier } from "./append-request";
import { sealBody } from "./event-body";
import { eventIdOf, linkKey, logicalIdOf, versionHash } from "./event-version";

const FUTURE_LIMIT_MS = 86_400_000;

interface PreparedRef {
  readonly from: string;
  readonly key: Uint8Array;
  readonly rel: string;
  readonly relClass: RelationClass;
  readonly target: string;
  readonly to: string;
}

const preparedRef = (
  event: { readonly id: string; readonly subject: string },
  target: string,
  rel: string
): PreparedRef => {
  const link = envelopeLinkOf(event, target, rel);
  return {
    ...link,
    target,
    key: linkKey(link.from, link.to, link.rel),
    relClass: relationClass(link.rel),
  };
};

export interface PreparedEvent {
  readonly actor: string | null;
  readonly basis: string;
  readonly body: Uint8Array;
  readonly delivery: DeliveryLease | undefined;
  readonly expects: string | null | undefined;
  readonly id: string;
  readonly keyScope: string;
  readonly logicalId: string;
  readonly occurredAt: Date;
  readonly receivedAt: Date;
  readonly refs: readonly PreparedRef[];
  readonly refTier: RefTier;
  readonly searchTerms: number[];
  readonly subject: string;
  readonly timeSource: "occurred" | "received";
  readonly type: string;
  readonly versionHash: Uint8Array;
}

const encodeInput = Schema.encodeSync(EventInput);

export const isFuture = (item: AppendItem, receivedAt: Date) =>
  item.event.occurredAt !== undefined &&
  DateTime.toEpochMillis(item.event.occurredAt) >
    receivedAt.getTime() + FUTURE_LIMIT_MS;

export const identityOf = (
  orgId: string,
  sourceId: string,
  item: AppendItem
) => {
  const { idempotencyKey, ...event } = encodeInput(item.event);
  const logicalId =
    item.logicalId ?? logicalIdOf(sourceId, idempotencyKey, event);
  const version = versionHash(event);
  return { id: eventIdOf(orgId, logicalId, version), logicalId, version };
};

export const prepareEvent = (
  orgId: string,
  sourceId: string,
  item: AppendItem,
  receivedAt: Date,
  searchKeys: Parameters<typeof indexTerms>[0]
) =>
  Effect.gen(function* () {
    const { id, logicalId, version } = identityOf(orgId, sourceId, item);
    const keyScope = ledgerScope(orgId, sourceId, item.target);
    const { title, text, url, data, occurredAt } = item.event;
    return {
      id,
      logicalId,
      versionHash: version,
      delivery: item.delivery,
      expects: item.expects,
      keyScope,
      type: item.event.type,
      subject: item.event.subject,
      actor: item.event.actor ?? null,
      occurredAt: occurredAt ? DateTime.toDateUtc(occurredAt) : receivedAt,
      receivedAt,
      timeSource: occurredAt ? "occurred" : "received",
      body: yield* sealBody(keyScope, orgId, id, {
        title,
        text,
        url,
        data,
        slackTriggerMessage: item.slackTriggerMessage,
      }),
      searchTerms: indexTerms(searchKeys, [title, text ?? ""]),
      refs: item.event.refs.map(({ to, rel }) =>
        preparedRef({ id, subject: item.event.subject }, to, rel)
      ),
      refTier: item.refTier,
      basis: item.basis,
    } satisfies PreparedEvent;
  });
