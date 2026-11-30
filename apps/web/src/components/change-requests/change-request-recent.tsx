import { useRecentChangeRequests } from "@/change-requests/recent-change-requests";
import { ChangeRequestRow } from "@/components/change-requests/change-request-row";

export function ChangeRequestRecent() {
  const recent = useRecentChangeRequests();
  if (recent.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col border-hairline border-t px-1.5 pt-2.5 pb-1.5">
      <h3 className="px-2 pb-1.5 text-ink-faint text-xs">Recent requests</h3>
      {recent.map((request) => (
        <ChangeRequestRow key={request.id} request={request} />
      ))}
    </section>
  );
}
