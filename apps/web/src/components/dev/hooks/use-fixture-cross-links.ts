import {
  launchTracker,
  PILOT_PLAN_FILE,
} from "@avazal/fixtures/chat-board-surfaces";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  conversationIdOf,
  FIXTURE_WORKSPACE_ID,
} from "@/components/dev/chat/fixtures/chat-fixture-board";
import {
  FIXTURE_LINKED_EVENT,
  FIXTURE_LINKED_THREAD,
  FIXTURE_SLACK_CANVAS,
  FIXTURE_SLACK_LIST,
  FIXTURE_SLACK_LIST_ITEM,
  FIXTURE_SLACK_PROFILE,
} from "@/components/dev/chat/fixtures/chat-type-fixtures";
import {
  FIXTURE_EVENTS,
  useFixtureSidebarData,
} from "@/components/dev/hooks/use-fixture-sidebar-data";
import { NO_EDITS } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { fixtureDetails } from "@/components/dev/mail/fixtures/mail-fixtures";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { threadQuery } from "@/mail/data/mail-queries";
import { refOf, refQuery } from "@/objects/ref-queries";

const listSummary = (url: string, item: string | null): ObjectSummary => ({
  _tag: "List",
  url,
  title: launchTracker.title,
  workspaceId: FIXTURE_WORKSPACE_ID,
  conversationId: conversationIdOf("C0DESIGN"),
  fileId: launchTracker.fileId,
  item: item === null ? null : ExternalId.make(item),
});

const slackSummaries: readonly [string, ObjectSummary][] = [
  [FIXTURE_SLACK_LIST, listSummary(FIXTURE_SLACK_LIST, null)],
  [
    FIXTURE_SLACK_LIST_ITEM,
    listSummary(
      FIXTURE_SLACK_LIST_ITEM,
      new URL(FIXTURE_SLACK_LIST_ITEM).searchParams.get("record_id")
    ),
  ],
  [
    FIXTURE_SLACK_CANVAS,
    {
      _tag: "File",
      url: FIXTURE_SLACK_CANVAS,
      title: PILOT_PLAN_FILE.title ?? PILOT_PLAN_FILE.name,
      workspaceId: FIXTURE_WORKSPACE_ID,
      conversationId: conversationIdOf("C0DESIGN"),
      fileId: PILOT_PLAN_FILE.id,
      kind: "canvas",
      messageId: null,
    },
  ],
  [
    FIXTURE_SLACK_PROFILE,
    {
      _tag: "Person",
      url: FIXTURE_SLACK_PROFILE,
      title: "Maya Chen",
      workspaceId: FIXTURE_WORKSPACE_ID,
      memberId: ExternalId.make("U0MAYA"),
    },
  ],
];

const fixtureSummaries = (): readonly [string, ObjectSummary][] => {
  const detail = fixtureDetails(NO_EDITS).find(
    (candidate) => candidate.thread.id === FIXTURE_LINKED_THREAD
  );
  const event = FIXTURE_EVENTS.find(({ id }) => id === "cevt_harbor");
  return [
    ...slackSummaries,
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
    seedQuery(
      queryClient,
      threadQuery(FIXTURE_LINKED_THREAD).queryKey,
      fixtureDetails(NO_EDITS).find(
        (candidate) => candidate.thread.id === FIXTURE_LINKED_THREAD
      )
    );
    for (const [url, summary] of fixtureSummaries()) {
      const ref = refOf(url);
      if (ref !== null) {
        seedQuery(queryClient, refQuery(url, ref).queryKey, summary);
      }
    }
  });
}
