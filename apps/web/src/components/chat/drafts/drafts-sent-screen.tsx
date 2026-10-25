import type { DraftsTab } from "@/chat/chat-view";

export function DraftsSentScreen({ tab }: { readonly tab: DraftsTab }) {
  return <div className="flex-1" data-tab={tab} />;
}
