import {
  PAST_MATCH_DAYS,
  type PastMatch,
  type PastMatchesQuery,
} from "@avazal/schema/ambient/triggers/past-match";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { ListActions } from "@avazal/ui/components/list/list-actions";
import { ListMeta } from "@avazal/ui/components/list/list-meta";
import { ListSwap } from "@avazal/ui/components/list/list-swap";
import { DataTable } from "@avazal/ui/components/tables/data-table";
import {
  CalendarBlankIcon,
  ChatTeardropIcon,
  HashIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { HashIcon as ChannelIcon } from "@/components/chat/chat-icons";
import { NotAMatch } from "@/components/triggers/editor/not-a-match";
import { MessageCell } from "@/components/triggers/message-cell";
import { TriggerPill } from "@/components/triggers/pills/trigger-pill";
import { ColumnHead } from "@/components/triggers/table/column-head";
import { LANE } from "@/components/triggers/table/trigger-columns";
import { personTime } from "@/mail/mail-time";
import { channelName } from "@/triggers/past-matches";
import { senderOf } from "@/triggers/trigger-history";
import { pastMatchesQuery } from "@/triggers/triggers-queries";

const keyOf = ({ message }: PastMatch) =>
  `${message.source}:${message.conversationId}:${message.id}`;

function Swap({
  children,
  enabled,
}: {
  readonly children: ReactNode;
  readonly enabled: boolean;
}) {
  return enabled ? <ListSwap>{children}</ListSwap> : children;
}

export function PastMatches({
  channels,
  people,
  query,
}: {
  readonly channels: readonly Conversation[];
  readonly people: readonly Member[];
  readonly query: PastMatchesQuery;
}) {
  const matches = useQuery(pastMatchesQuery(query)).data;
  const [now] = useState(() => new Date());
  const { triggerId } = query;
  if (matches === undefined) {
    return null;
  }
  return (
    <section
      aria-label="Past matches"
      className="flex w-160 max-w-full shrink-0 flex-col gap-1.5"
      data-design="trigger-matches"
    >
      <h2 className="px-3.5 font-normal text-ink-faint text-xs leading-4">
        Past matches
      </h2>
      <Swap enabled={triggerId !== undefined}>
        <DataTable<PastMatch>
          body={
            matches.length === 0
              ? [
                  {
                    _tag: "Full",
                    key: "empty",
                    content: (
                      <span className="flex h-9 items-center pl-3.5 text-ink-muted text-label">
                        No matches in the last {PAST_MATCH_DAYS} days.
                      </span>
                    ),
                  },
                ]
              : [
                  {
                    _tag: "Rows",
                    key: "matches",
                    rows: matches,
                  },
                ]
          }
          columns={[
            {
              id: "message",
              header: (
                <ColumnHead
                  className="pr-3 pl-3.5"
                  icon={ChatTeardropIcon}
                  label="Message"
                />
              ),
              cell: (match) => (
                <MessageCell
                  className="pl-3.5"
                  sender={senderOf(match.senderId, people)}
                  text={match.excerpt}
                />
              ),
            },
            {
              id: "channel",
              width: 112,
              header: <ColumnHead icon={HashIcon} label="Channel" />,
              cell: (match) => (
                <span className={LANE}>
                  <TriggerPill
                    lead={
                      <ChannelIcon className="size-2.5 shrink-0 text-icon" />
                    }
                  >
                    {channelName(match.message.conversationId, channels)}
                  </TriggerPill>
                </span>
              ),
            },
            {
              id: "time",
              width: 112,
              header: <ColumnHead icon={CalendarBlankIcon} label="Time" />,
              cell: (match) => (
                <span className={LANE}>
                  <ListMeta className="text-left text-ink-faint text-label leading-4.5">
                    {personTime(match.at, now)}
                  </ListMeta>
                  {triggerId === undefined ? null : (
                    <ListActions>
                      <NotAMatch
                        message={match.message}
                        query={query}
                        triggerId={triggerId}
                      />
                    </ListActions>
                  )}
                </span>
              ),
            },
          ]}
          frameClassName="shrink-0"
          label="Past matches"
          rowKey={keyOf}
          rowProps={() => ({ "data-design": "past-match" })}
          variant="contained"
        />
      </Swap>
    </section>
  );
}
