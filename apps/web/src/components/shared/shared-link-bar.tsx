import { GlobeSimpleIcon } from "@phosphor-icons/react";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { continueWithSlack } from "@/components/shared/shared-session";

export function SharedLinkBar({
  action,
  sharedBy,
}: {
  readonly action: string;
  readonly sharedBy: string | undefined;
}) {
  return (
    <div
      className="flex h-12 shrink-0 items-center gap-2.5 border-border border-b bg-panel px-6"
      data-design="shared-link-bar"
    >
      <GlobeSimpleIcon aria-hidden className="size-3.5 shrink-0 text-icon" />
      <span className="text-ink-body text-label leading-4">
        Anyone with the link can view
      </span>
      {sharedBy === undefined ? null : (
        <span className="truncate text-ink-faint text-label leading-4">
          Shared by {sharedBy}
        </span>
      )}
      <span className="flex-1" />
      <button
        className="flex h-7.5 shrink-0 items-center gap-1.5 rounded-item bg-ink px-3 font-medium text-label text-panel outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring/40"
        onClick={continueWithSlack}
        type="button"
      >
        <ProviderMark className="size-3.5" provider="slack" />
        Continue with Slack to {action}
      </button>
    </div>
  );
}
