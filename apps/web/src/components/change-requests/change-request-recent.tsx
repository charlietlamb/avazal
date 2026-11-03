import type { ChangeRequestId } from "@avazal/schema/change-requests";
import { useRecentChangeRequests } from "@/change-requests/recent-change-requests";
import { ChangeRequestRow } from "@/components/change-requests/change-request-row";

export function ChangeRequestRecent({
  currentId,
}: {
  readonly currentId: ChangeRequestId | null;
}) {
  const recent = useRecentChangeRequests();
  if (recent.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col border-hairline border-t px-1.5 pt-2.5 pb-1.5">
      <p className="px-2 pb-1.5 text-ink-faint text-xs">
        Recent on this device
      </p>
      {recent.map((request) => (
        <ChangeRequestRow
          current={request.id === currentId}
          key={request.id}
          request={request}
        />
      ))}
    </div>
  );
}
