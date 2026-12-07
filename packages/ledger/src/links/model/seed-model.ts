import { Schema } from "effect";
import type { RelationClass } from "../../schema/relation";
import { LinkModel } from "./link-model";
import { behaviourOf, canonical } from "./relations";
import { seed } from "./seed";

export const seedModel = Schema.decodeUnknownSync(LinkModel)(seed);

export const canonicalOf = <
  End extends string,
  L extends { readonly from: End; readonly rel: string; readonly to: End },
>(
  link: L
) => canonical<End, L>(seedModel, link);

export const envelopeLinkOf = (
  event: { readonly id: string; readonly subject: string },
  target: string,
  rel: string
) => {
  const link = canonicalOf({ from: event.id, to: target, rel });
  return link.to === event.id ? { ...link, to: event.subject } : link;
};

export const relationClass = (rel: string): RelationClass =>
  behaviourOf(seedModel, rel);
