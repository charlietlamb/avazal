import type { Source } from "@/ledger/api/contract/source";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";

export const senderOf = (source: Source) =>
  source.kind === "webhook" ? source.webhook.sender : undefined;

export const senderLabel = (source: Source) => {
  const sender = senderOf(source);
  return sender && `${SOURCE_KIND_LABEL.webhook} · ${sender.domain}`;
};
