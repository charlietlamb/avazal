import type { HuddlesPage } from "@avazal/schema/chat/surfaces";
import { List } from "@avazal/ui/components/list/list";
import { LiveHuddleRow } from "@/components/chat/huddles/live-huddle-row";
import { RecentHuddleRow } from "@/components/chat/huddles/recent-huddle-row";

export function HuddleList({ page }: { readonly page: HuddlesPage }) {
  return (
    <List>
      {page.live.length === 0 ? null : (
        <List.Group label="Live now">
          {page.live.map((entry) => (
            <LiveHuddleRow entry={entry} key={entry.messageId} />
          ))}
        </List.Group>
      )}
      <List.Group label="Recent">
        {page.recent.length === 0 ? (
          <li className="flex h-9 items-center px-3 text-ink-faint text-xs leading-4">
            Huddles from your channels and DMs will show up here.
          </li>
        ) : (
          page.recent.map((entry) => (
            <RecentHuddleRow entry={entry} key={entry.messageId} />
          ))
        )}
      </List.Group>
    </List>
  );
}
