import { FileTextIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { commandItem } from "@/command-menu/command-item";
import { useCommandMenuWanted } from "@/command-menu/command-menu-state";
import { recentPlaceKey } from "@/command-menu/recent/recent-place-key";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import { TabMarkIcon } from "@/components/shell/tab-mark-icon";
import { documentsQuery } from "@/documents/api/documents-queries";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";
import type { DocumentTab } from "@/tabs/store/tab-schema";

export function useFilePlacesSource() {
  const wanted = useCommandMenuWanted();
  const open = useOpenTab();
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
              icon: <TabMarkIcon mark={<FileTextIcon />} />,
              onSelect: () => open(tab),
              tab,
            }),
          ];
        }),
      },
    ],
  });
}
