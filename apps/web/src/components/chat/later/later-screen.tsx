import type { LaterState } from "@avazal/schema/chat-saved";

export function LaterScreen({ state }: { readonly state: LaterState }) {
  return <div className="flex-1" data-state={state} />;
}
