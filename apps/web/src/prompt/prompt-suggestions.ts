import { itemListKey } from "@avazal/schema/ambient/triggers/item-list";
import type { PromptRefTarget } from "@avazal/schema/ambient/triggers/prompt";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import { rankBy } from "@avazal/schema/match";
import {
  channelSuggestions,
  type Suggestion,
  type Trigger,
} from "@/chat/composer/mentions/autocomplete";
import type { Place } from "@/triggers/places";
import type { ShownAgent } from "@/triggers/shown-agent";
import { listTitle } from "@/triggers/trigger-routes";

export interface PromptAgent {
  readonly detail: string | null;
  readonly harness: ShownAgent;
  readonly id: string;
  readonly label: string;
}

export interface PromptSources {
  readonly agents: readonly PromptAgent[];
  readonly channels: readonly Conversation[];
  readonly lists: readonly CanvasEntry[];
  readonly people: readonly Member[];
  readonly places: readonly Place[];
}

export type PromptSuggestion =
  | Extract<Suggestion, { readonly kind: "channel" | "member" }>
  | { readonly kind: "place"; readonly place: Place }
  | { readonly kind: "agent"; readonly agent: PromptAgent }
  | { readonly kind: "list"; readonly list: CanvasEntry };

export const PROMPT_TRIGGERS: ReadonlySet<Trigger> = new Set(["#", "@"]);

const PER_GROUP = 6;

const LABEL: Readonly<Record<PromptSuggestion["kind"], string | null>> = {
  channel: "Channels",
  place: null,
  list: "Lists",
  agent: "Agents",
  member: "People",
};

export const promptGroupLabel = (kind: PromptSuggestion["kind"]) => LABEL[kind];

const top = <T>(
  items: Iterable<T>,
  label: (item: T) => string,
  query: string
) => rankBy(items, label, query).slice(0, PER_GROUP);

const personName = (member: Member) => member.displayName || member.name;

const isPerson = (member: Member) =>
  member.kind === "person" && !member.deleted;

export const promptSuggestions = (
  sources: PromptSources,
  trigger: Trigger,
  query: string
): readonly PromptSuggestion[] => {
  switch (trigger) {
    case "#":
      return [
        ...channelSuggestions(sources.channels, query, PER_GROUP),
        ...top(sources.places, ({ label }) => label, query).map(
          (place) => ({ kind: "place", place }) as const
        ),
        ...top(sources.lists, listTitle, query).map(
          (list) => ({ kind: "list", list }) as const
        ),
      ];
    case "@":
      return [
        ...top(sources.agents, ({ label }) => label, query).map(
          (agent) => ({ kind: "agent", agent }) as const
        ),
        ...top(sources.people.filter(isPerson), personName, query).map(
          (member) => ({ kind: "member", member, outside: false }) as const
        ),
      ];
    default:
      return [];
  }
};

export const suggestionRef = (
  suggestion: PromptSuggestion
): PromptRefTarget => {
  switch (suggestion.kind) {
    case "channel":
      return {
        kind: "channel",
        id: suggestion.conversation.id,
        label: suggestion.conversation.name ?? "channel",
      };
    case "place":
      return { kind: "channel", ...suggestion.place };
    case "member":
      return {
        kind: "person",
        id: `member:${suggestion.member.externalId}`,
        label: personName(suggestion.member),
      };
    case "agent":
      return {
        kind: "agent",
        id: suggestion.agent.id,
        label: suggestion.agent.label,
      };
    default:
      return {
        kind: "list",
        id: itemListKey({
          conversationId: suggestion.list.conversationId,
          listId: suggestion.list.fileId,
        }),
        label: listTitle(suggestion.list),
      };
  }
};

export const promptSuggestionKey = (suggestion: PromptSuggestion) => {
  const { id, kind } = suggestionRef(suggestion);
  return `${kind}:${id}`;
};
