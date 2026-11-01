import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  FIXTURE_LINKED_EVENT,
  FIXTURE_LINKED_THREAD,
} from "@/components/dev/chat-type-fixtures";
import { NO_EDITS } from "@/components/dev/mail-fixture-edits";
import { fixtureDetails } from "@/components/dev/mail-fixtures";
import {
  FIXTURE_EVENTS,
  useFixtureSidebarData,
} from "@/components/dev/use-fixture-sidebar-data";
import { threadQuery } from "@/mail/mail-queries";
import { refOf, refQuery } from "@/objects/ref-queries";

const fixtureSummaries = (): readonly [string, ObjectSummary][] => {
  const detail = fixtureDetails(NO_EDITS).find(
    (candidate) => candidate.thread.id === FIXTURE_LINKED_THREAD
  );
  const event = FIXTURE_EVENTS.find(({ id }) => id === "cevt_harbor");
  return [
    ...(detail === undefined
      ? []
      : [
          [
            `https://www.avazal.com/?thread=${FIXTURE_LINKED_THREAD}`,
            {
              _tag: "MailThread",
              id: FIXTURE_LINKED_THREAD,
              url: `https://www.avazal.com/o/${FIXTURE_LINKED_THREAD}`,
              title: detail.thread.subject,
              lastAt: detail.thread.lastMessageAt,
            },
          ] as [string, ObjectSummary],
        ]),
    ...(event === undefined
      ? []
      : [
          [
            FIXTURE_LINKED_EVENT,
            {
              _tag: "CalendarEvent",
              id: "cevt_harbor",
              url: FIXTURE_LINKED_EVENT,
              title: event.title,
              time: event.time,
              meetingLink: null,
            },
          ] as [string, ObjectSummary],
        ]),
  ];
};

export function useFixtureCrossLinks() {
  const queryClient = useQueryClient();
  useFixtureSidebarData();
  useState(() => {
    const key = threadQuery(FIXTURE_LINKED_THREAD).queryKey;
    queryClient.setQueryDefaults(key, { enabled: false });
    const detail = fixtureDetails(NO_EDITS).find(
      (candidate) => candidate.thread.id === FIXTURE_LINKED_THREAD
    );
    if (detail !== undefined) {
      queryClient.setQueryData(key, detail);
    }
    for (const [url, summary] of fixtureSummaries()) {
      const ref = refOf(url);
      if (ref !== null) {
        const { queryKey } = refQuery(url, ref);
        queryClient.setQueryDefaults(queryKey, { enabled: false });
        queryClient.setQueryData(queryKey, summary);
      }
    }
  });
}
