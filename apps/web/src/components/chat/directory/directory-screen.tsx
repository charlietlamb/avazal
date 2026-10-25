import type { DirectoryTab } from "@/chat/chat-view";
import { ChannelsTab } from "@/components/chat/directory/channels-tab";
import { DirectoryTabs } from "@/components/chat/directory/directory-tabs";
import { GroupsTab } from "@/components/chat/directory/groups-tab";
import { PeopleTab } from "@/components/chat/directory/people-tab";
import { useDirectoryCounts } from "@/components/chat/directory/use-directory-data";

function TabBody({ tab }: { readonly tab: DirectoryTab }) {
  switch (tab) {
    case "channels":
      return <ChannelsTab />;
    case "groups":
      return <GroupsTab />;
    case "external":
      return <PeopleTab external key="external" />;
    default:
      return <PeopleTab external={false} key="people" />;
  }
}

export function DirectoryScreen({ tab }: { readonly tab: DirectoryTab }) {
  return (
    <section
      aria-label="Directory"
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <DirectoryTabs active={tab} counts={useDirectoryCounts()} />
      <TabBody tab={tab} />
    </section>
  );
}
