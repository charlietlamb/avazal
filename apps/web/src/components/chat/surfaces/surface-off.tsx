import type { ProviderLink } from "@avazal/schema/chat-surfaces";
import type { LinkTarget } from "@/chat/provider-links";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { PaneMessage } from "@/components/layout/pane-message";

export function SurfaceOff({
  link,
  reason,
  title,
  to,
}: {
  readonly link: ProviderLink | null;
  readonly reason: string;
  readonly title: string;
  readonly to: LinkTarget;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6 pb-16">
      <PaneMessage description={reason} title={title} />
      {link === null ? (
        <LinkOutLabel className="font-medium text-ink-muted text-xs" to={to} />
      ) : (
        <ProviderLinkOut link={link} />
      )}
    </div>
  );
}
