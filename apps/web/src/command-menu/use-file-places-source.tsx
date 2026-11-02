import { useQuery } from "@tanstack/react-query";
import { commandItem } from "@/command-menu/command-item";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/command-sources";
import { recentPlaceKey } from "@/command-menu/recent-place-key";
import { TabMarkIcon } from "@/components/shell/tab-mark-icon";
import { useTabView } from "@/components/tabs/tab-view";
import { documentsQuery } from "@/documents/documents-queries";
import type { DocumentTab } from "@/tabs/tab-model";
import { useOpenTab } from "@/tabs/use-open-tab";

export function useFilePlacesSource() {
  const wanted = useCommandMenuWanted();
  const open = useOpenTab();
  const viewOf = useTabView();
  const nodes = useQuery({ ...documentsQuery(), enabled: wanted }).data ?? [];
  useCommandSource({
    app: "files",
    scope: "global",
    build: () => [
      {
        heading: "Files",
        kind: "places",
        shown: "searching",
        items: nodes.flatMap((node) => {
          if (node.kind !== "file") {
            return [];
          }
          const tab: DocumentTab = {
            id: node.id,
            kind: "document",
            title: node.name,
          };
          return [
            commandItem({
              key: recentPlaceKey(tab),
              label: node.name,
              hint: "Document",
              icon: <TabMarkIcon mark={viewOf(tab).mark} />,
              onSelect: () => open(tab),
              tab,
            }),
          ];
        }),
      },
    ],
  });
}
