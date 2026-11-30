import type { CalendarEventView } from "@avazal/schema/calendar/api";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import type {
  ObjectSummary,
  SummaryOf,
} from "@avazal/schema/refs/object-summary";
import { formatLocalDay } from "@avazal/ui/lib/time/format-date";
import { weekdayClock, weekStamp } from "@avazal/ui/lib/time/time-label";
import {
  CalendarBlankIcon,
  ChatCircleIcon,
  CheckCircleIcon,
  EnvelopeSimpleIcon,
  FileTextIcon,
  HashIcon,
  type Icon,
  ListChecksIcon,
  LockSimpleIcon,
  NoteIcon,
  PaperclipIcon,
  RobotIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { localDateFromKey } from "@/calendar/layout/calendar-layout";
import { displaySubject } from "@/mail/threads/thread-row-text";
import { artifactMeta } from "@/viewables/artifacts/artifact-meta";
import { VIEWABLE_KINDS } from "@/viewables/viewable-kinds";

type Tag = ObjectSummary["_tag"];

interface ObjectKind<T extends Tag> {
  readonly detail: (
    summary: SummaryOf<T>,
    now: Date,
    timeZone: string
  ) => string | null;
  readonly icon: (summary: SummaryOf<T>) => Icon;
  readonly label: (summary: SummaryOf<T>) => string;
  readonly noun: string;
}

const pillWhen = (
  { time }: Pick<CalendarEventView, "time">,
  timeZone: string
) => {
  if (time._tag === "Timed") {
    return weekdayClock(time.start, timeZone);
  }
  const day = localDateFromKey(time.startDate);
  return day === undefined
    ? "All day"
    : `${formatLocalDay(day, "EEE")} all day`;
};

const MARKDOWN_EXTENSION = /\.md$/i;

const CHANNEL_ICONS: Partial<Record<SummaryOf<"Conversation">["kind"], Icon>> =
  { channel: HashIcon, private: LockSimpleIcon };

const OBJECT_KINDS: { readonly [T in Tag]: ObjectKind<T> } = {
  MailThread: {
    noun: "Email",
    icon: () => EnvelopeSimpleIcon,
    label: ({ title }) => displaySubject(title),
    detail: ({ lastAt }, now, timeZone) => weekStamp(lastAt, now, timeZone),
  },
  CalendarEvent: {
    noun: "Event",
    icon: () => CalendarBlankIcon,
    label: ({ title }) => title || "(no title)",
    detail: (summary, _now, timeZone) => pillWhen(summary, timeZone),
  },
  Document: {
    noun: "Document",
    icon: () => FileTextIcon,
    label: ({ title }) => title.replace(MARKDOWN_EXTENSION, "") || "Untitled",
    detail: () => null,
  },
  Conversation: {
    noun: "Conversation",
    icon: ({ kind }) => CHANNEL_ICONS[kind] ?? ChatCircleIcon,
    label: ({ title }) => title,
    detail: ({ message }) => (message === null ? null : "Message"),
  },
  List: {
    noun: "List",
    icon: () => ListChecksIcon,
    label: ({ title }) => title,
    detail: ({ item }) => (item === null ? null : "Item"),
  },
  File: {
    noun: "File",
    icon: ({ kind }) => (kind === "canvas" ? NoteIcon : PaperclipIcon),
    label: ({ title }) => title,
    detail: () => null,
  },
  Person: {
    noun: "Person",
    icon: () => UserIcon,
    label: ({ title }) => title,
    detail: () => null,
  },
  Run: {
    noun: "Agent run",
    icon: () => RobotIcon,
    label: ({ title }) => title,
    detail: () => null,
  },
  Artifact: {
    noun: "Artifact",
    icon: ({ kind }) => VIEWABLE_KINDS[kind].icon,
    label: ({ title }) => title,
    detail: ({ kind, items }) => artifactMeta(kind, items),
  },
  LinearIssue: {
    noun: "Issue",
    icon: () => CheckCircleIcon,
    label: ({ identifier, title }) => `${identifier} ${title}`,
    detail: ({ state }) => state.name,
  },
};

export const objectKind = <T extends Tag>(summary: SummaryOf<T>) =>
  OBJECT_KINDS[summary._tag] as ObjectKind<T>;

const PROVIDER_NOUNS: { readonly [T in ObjectRef["_tag"]]: string } = {
  MailMessage: "Gmail message",
  MailThread: "Gmail thread",
  CalendarEvent: "Google Calendar event",
  ChatRef: "Slack conversation",
  ChatList: "Slack list",
  ChatMember: "Slack profile",
  RemoteFile: "Google Drive file",
  LinearIssue: "Linear issue",
  Avazal: "Avazal link",
};

export const providerNoun = (ref: ObjectRef) => {
  if (ref._tag === "ChatRef" && ref.message !== null) {
    return "Slack message";
  }
  if (ref._tag === "ChatList" && ref.item !== null) {
    return "Slack list item";
  }
  if (ref._tag === "RemoteFile") {
    return ref.provider === "slack" ? "Slack canvas" : "Google Drive file";
  }
  return PROVIDER_NOUNS[ref._tag];
};
