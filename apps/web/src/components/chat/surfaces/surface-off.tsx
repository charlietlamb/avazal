import type { ProviderLink } from "@avazal/schema/chat-surfaces";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { PaneMessage } from "@/components/layout/pane-message";

export function SurfaceOff({
  link,
  reason,
  title,
}: {
  readonly link: ProviderLink | null;
  readonly reason: string;
  readonly title: string;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6 pb-16">
      <PaneMessage description={reason} title={title} />
      <ProviderLinkOut link={link} />
    </div>
  );
}
