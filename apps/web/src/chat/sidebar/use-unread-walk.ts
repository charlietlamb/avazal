import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { SidebarSection } from "@avazal/schema/chat/sidebar/sections";
import { useState } from "react";
import { placeHeld } from "@/chat/sidebar/held-place";
import type { SidebarGroup } from "@/chat/sidebar/sidebar-groups";
import { useHeldRow } from "@/chat/sidebar/use-held-row";

interface UnreadWalk {
  readonly from?: string | null;
  readonly origin: string | null;
  readonly places: ReadonlyMap<string, SidebarRow>;
  readonly sections: readonly SidebarSection[];
  readonly to: string;
}

export function useUnreadWalk(
  openId: string | null,
  sections: readonly SidebarSection[],
  rows: readonly SidebarRow[]
) {
  const held = useHeldRow(rows, openId);
  const [walk, setWalk] = useState<UnreadWalk | null>(null);
  if (
    walk &&
    (walk.sections !== sections || (openId !== walk.from && openId !== walk.to))
  ) {
    setWalk(null);
  } else if (walk && openId === walk.to && walk.from !== undefined) {
    setWalk({ ...walk, from: undefined });
  }

  const holdJump = (to: string) => {
    const next = rows.find((row) => row.conversation.id === to);
    if (!next) {
      return;
    }
    const places = new Map(walk?.places);
    if (held && !places.has(held.conversation.id)) {
      places.set(held.conversation.id, held);
    }
    places.set(to, next);
    setWalk({
      origin: walk ? walk.origin : openId,
      from: openId,
      to,
      sections,
      places,
    });
  };

  const place = (
    group: (input: readonly SidebarRow[]) => readonly SidebarGroup[]
  ) => {
    if (!walk) {
      return placeHeld(rows, held, group);
    }
    const live = new Map<string, SidebarRow>();
    const positioned = rows.map((row) => {
      const previous = walk.places.get(row.conversation.id);
      if (!previous || row.unread > 0 || row.mentions > 0) {
        return row;
      }
      live.set(row.conversation.id, row);
      return { ...row, unread: previous.unread, mentions: previous.mentions };
    });
    return group(positioned).map((section) => ({
      ...section,
      rows: section.rows.map((row) => live.get(row.conversation.id) ?? row),
    }));
  };
  return { place, holdJump, origin: walk?.origin };
}
