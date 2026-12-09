import type { TriggerChannel } from "@avazal/ledger/schema/trigger";
import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import type { Conversation } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  SlackChannelId,
} from "@avazal/schema/chat/ids";
import type { PromptRef } from "@avazal/triggers/schema/prompt";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { ledger } from "@/ledger/api/ledger";
import type { TriggerPlaces } from "@/triggers/triggers-backend";

const VIEW_PREFIX = "chcv_";

const LEDGER_WORKSPACE = ChatWorkspaceId.make("chws_ledger");

const NONE: readonly never[] = [];

const conversationOf = ({ id, name }: TriggerChannel): Conversation => ({
  id: ConversationId.make(`${VIEW_PREFIX}${id}`),
  workspaceId: LEDGER_WORKSPACE,
  externalId: SlackChannelId.make(id),
  kind: "channel",
  name,
  topic: null,
  purpose: null,
  dmMemberId: null,
  shared: "none",
  archived: false,
  readOnly: false,
  postingRestricted: false,
  threadsRestricted: false,
  tabs: [],
  huddle: null,
  latestMessageAt: null,
});

const mapChannelIds = (
  refs: readonly PromptRef[],
  idOf: (id: string) => string
): PromptRef[] =>
  refs.map((ref) =>
    ref.kind === "channel" ? { ...ref, id: idOf(ref.id) } : ref
  );

export const slackChannelIdOf = (id: string) =>
  id.startsWith(VIEW_PREFIX) ? id.slice(VIEW_PREFIX.length) : id;

export const viewChannelIdOf = (id: string) => `${VIEW_PREFIX}${id}`;

export const slackRefsOf = (refs: readonly PromptRef[]) =>
  mapChannelIds(refs, slackChannelIdOf);

export const viewRefsOf = (refs: readonly PromptRef[]) =>
  mapChannelIds(refs, viewChannelIdOf);

const channelsOptions = (
  operation: "triggers.channels" | "triggers.organizationChannels"
) =>
  queryOptions({
    queryKey: ["ledger", "triggers", operation] as const,
    queryFn: () => ledger(operation, {}),
    select: ({ items }) => items.map(conversationOf),
  });

export function useLedgerPlaces(scope: TriggerScope): TriggerPlaces {
  const { data } = useQuery(
    channelsOptions(
      scope === "team" ? "triggers.organizationChannels" : "triggers.channels"
    )
  );
  return {
    channels: data ?? NONE,
    lists: NONE,
    people: NONE,
  };
}
