import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { SESSION_PLACEHOLDERS } from "@/ledger/features/settings/sessions/session-placeholders";
import { SessionsPanel } from "@/ledger/features/settings/sessions/sessions-panel";
import { SessionsSection } from "@/ledger/features/settings/sessions/sessions-section";

export function SessionsPageSkeleton() {
  return (
    <SessionsPanel>
      <SkeletonScope>
        <div aria-label="Loading sessions" className="contents" role="status">
          <SessionsSection sessions={SESSION_PLACEHOLDERS} />
        </div>
      </SkeletonScope>
    </SessionsPanel>
  );
}
