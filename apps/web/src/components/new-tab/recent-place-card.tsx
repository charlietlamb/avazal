import { plural } from "@avazal/ui/lib/text/plural";
import { shortAge } from "@avazal/ui/lib/time/time-label";
import { useQuery } from "@tanstack/react-query";
import { messagesQuery } from "@/chat/data/chat-queries";
import type { RecentPlace } from "@/command-menu/recent/recent-places";
import { ChatPreview, latestLines } from "@/components/new-tab/chat-preview";
import { DocumentPreview } from "@/components/new-tab/document-preview";
import { MailPreview } from "@/components/new-tab/mail-preview";
import { PlacePreview } from "@/components/new-tab/place-preview";
import { RecentCard } from "@/components/new-tab/recent-card";
import type { TabView } from "@/components/tabs/tab-views";
import { documentQuery } from "@/documents/api/documents-queries";
import { threadQuery } from "@/mail/data/mail-queries";
import { recentPlaceKind } from "@/tabs/store/recent-place-kind";
import {
  type ChatTab,
  type DocumentTab,
  isChatTab,
  isDocumentTab,
  isThreadTab,
  type ThreadTab,
} from "@/tabs/store/tab-schema";

const PLACE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  drafts: "Emails you haven't sent yet",
  scheduled: "Emails queued to send later",
  rescue: "Mail that might not be spam",
  calendar: "Your schedule and upcoming events",
  "home:mail": "Everything in your inbox",
  "home:files": "Your workspace documents",
  "home:agents": "Coding agents working for you",
  "home:chat": "Mentions, replies and threads",
};

interface CardProps {
  readonly now: Date;
  readonly onOpen: () => void;
  readonly view: TabView;
}

const badgeOf = (view: TabView) =>
  view.indicator?.kind === "count" ? view.indicator.count : null;

const missing = (query: { readonly isError: boolean }, empty: boolean) =>
  query.isError || empty;

const fallbackOf = (place: RecentPlace, view: TabView) => (
  <PlacePreview
    description={PLACE_DESCRIPTIONS[place.id] ?? recentPlaceKind(place)}
    mark={view.mark}
  />
);

const ageOf = (at: Date | string | undefined, now: Date) =>
  at === undefined ? null : shortAge(at, now);

function ChatCard({
  place,
  now,
  onOpen,
  view,
}: CardProps & { readonly place: ChatTab }) {
  const query = useQuery(messagesQuery(place.workspaceId, place.id));
  const page = query.data;
  return (
    <RecentCard
      badge={badgeOf(view)}
      label={view.title}
      mark={view.mark}
      meta={null}
      onOpen={onOpen}
      preview={
        missing(query, page !== undefined && latestLines(page).length === 0) ? (
          fallbackOf(place, view)
        ) : (
          <ChatPreview page={page} />
        )
      }
      time={ageOf(page?.messages.at(-1)?.sentAt, now)}
    />
  );
}

function MailCard({
  place,
  now,
  onOpen,
  view,
}: CardProps & { readonly place: ThreadTab }) {
  const query = useQuery(threadQuery(place.id));
  const detail = query.data;
  const count = detail?.thread.messageCount;
  return (
    <RecentCard
      badge={null}
      label={recentPlaceKind(place)}
      mark={view.mark}
      meta={count === undefined ? null : plural(count, "message")}
      onOpen={onOpen}
      preview={
        missing(query, false) ? (
          fallbackOf(place, view)
        ) : (
          <MailPreview detail={detail} />
        )
      }
      time={ageOf(detail?.thread.lastMessageAt, now)}
    />
  );
}

function DocumentCard({
  place,
  now,
  onOpen,
  view,
}: CardProps & { readonly place: DocumentTab }) {
  const query = useQuery(documentQuery(place.id));
  const document = query.data;
  return (
    <RecentCard
      badge={null}
      label={view.title}
      mark={view.mark}
      meta={null}
      onOpen={onOpen}
      preview={
        missing(query, false) ? (
          fallbackOf(place, view)
        ) : (
          <DocumentPreview document={document} />
        )
      }
      time={ageOf(document?.node.updatedAt, now)}
    />
  );
}

export function RecentPlaceCard({
  place,
  ...props
}: CardProps & { readonly place: RecentPlace }) {
  if (isChatTab(place)) {
    return <ChatCard place={place} {...props} />;
  }
  if (isThreadTab(place)) {
    return <MailCard place={place} {...props} />;
  }
  if (isDocumentTab(place)) {
    return <DocumentCard place={place} {...props} />;
  }
  return (
    <RecentCard
      badge={badgeOf(props.view)}
      label={props.view.title}
      mark={props.view.mark}
      meta={null}
      onOpen={props.onOpen}
      preview={fallbackOf(place, props.view)}
      time={null}
    />
  );
}
