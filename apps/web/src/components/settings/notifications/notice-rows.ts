import type { NoticeKind } from "@avazal/schema/chat/notices/notice-settings";

export interface NoticeRow {
  readonly kind: NoticeKind;
  readonly label: string;
}

export interface NoticeGroup {
  readonly rows: readonly NoticeRow[];
  readonly title: string;
}

export const NOTICE_GROUPS: readonly NoticeGroup[] = [
  {
    title: "Slack",
    rows: [
      { kind: "dm", label: "Direct messages" },
      { kind: "mention", label: "Mentions" },
      { kind: "reply", label: "Replies in threads I follow" },
      { kind: "keyword", label: "My keywords" },
    ],
  },
  {
    title: "Todos",
    rows: [
      { kind: "todoAssigned", label: "Assigned to me" },
      { kind: "todoStatus", label: "Status changes on my todos" },
      { kind: "todoComment", label: "Comments on my todos" },
      { kind: "todoOther", label: "Anything else on my lists" },
    ],
  },
  {
    title: "Avazal",
    rows: [
      { kind: "urgent", label: "Urgent asks for me" },
      { kind: "reminder", label: "Reminders" },
      { kind: "agent", label: "Agents needing me or finishing" },
      { kind: "mail", label: "Mail needing a reply" },
    ],
  },
];
