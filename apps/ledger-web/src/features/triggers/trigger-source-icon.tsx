import type { SourceKind } from "@/api/contract/source";
import { SourceIcon } from "@/components/source-icon/source-icon";

export function TriggerSourceIcon({ kind }: { readonly kind: SourceKind }) {
  return <SourceIcon kind={kind} size={kind === "vercel" ? 11 : 12} />;
}
