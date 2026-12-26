import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { SidebarSection } from "@avazal/schema/chat/sidebar/sections";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { placeHeld } from "@/chat/sidebar/held-place";
import type { SidebarGroup } from "@/chat/sidebar/sidebar-groups";
import { useHeldRow } from "@/chat/sidebar/use-held-row";
import type { ChatView } from "@/chat/view/chat-view";
import { rememberReading } from "@/components/chat/stream/stream-scroll-position";

interface ReturnTarget {
  readonly origin: string | null;
  readonly resume: (() => ChatView) | null;
}

interface UnreadWalk extends ReturnTarget {
  readonly from?: string | null;
  readonly places: ReadonlyMap<string, SidebarRow>;
  readonly sections: readonly SidebarSection[];
  readonly to: string;
}

function usePreviousChat(
  current: Extract<ChatView, { kind: "conversation" }> | null,
  walkTo: string | undefined
) {
  const client = useQueryClient();
  const [last, setLast] = useState(current);
  const [previous, setPrevious] = useState<ReturnTarget | null>(null);
  if (last?.conversationId !== current?.conversationId) {
    const returning =
      previous?.origin === current?.conversationId && previous?.resume === null;
    setLast(current);
    setPrevious(
      last && current && !returning && walkTo !== current.conversationId
        ? { origin: last.conversationId, resume: rememberReading(client, last) }
        : null
    );
  } else if (
    last?.threadId !== current?.threadId ||
    last?.messageId !== current?.messageId
  ) {
    setLast(current);
  }
  return [previous, setPrevious] as const;
}

export function useUnreadWalk(
  view: ChatView | null,
  sections: readonly SidebarSection[],
  rows: readonly SidebarRow[]
) {
  const client = useQueryClient();
  const current = view?.kind === "conversation" ? view : null;
  const openId =
    view?.kind === "activity"
      ? (view.conversationId ?? null)
      : (current?.conversationId ?? null);
  const held = useHeldRow(rows, openId);
  const [walk, setWalk] = useState<UnreadWalk | null>(null);
  const [previous, setPrevious] = usePreviousChat(current, walk?.to);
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
      resume: walk ? walk.resume : rememberReading(client, view),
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
  const target = walk ?? previous;
  const resume = target?.resume;
  const jumpBack =
    resume &&
    target.origin !== openId &&
    (!walk || openId === walk.to) &&
    rows.some((row) => row.conversation.id === target.origin)
      ? {
          id: target.origin,
          run: () => {
            setWalk(null);
            setPrevious({ origin: target.origin, resume: null });
            return resume();
          },
        }
      : null;

  return { place, holdJump, jumpBack, origin: walk?.origin };
}
