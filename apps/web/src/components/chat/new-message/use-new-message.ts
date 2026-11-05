import type { Member } from "@avazal/schema/chat";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { patchChatSearch } from "@/chat/chat-view";
import { failureReason } from "@/chat/composer/send-failure";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/chat-context";
import {
  usePeople,
  useUsergroups,
} from "@/components/chat/directory/use-directory-data";
import {
  type PickerItem,
  pickerItems,
  withRecipients,
} from "@/components/chat/new-message/new-message-picker";
import { closeNewMessage } from "@/components/chat/new-message/new-message-store";
import { useOpenDirectMessage } from "@/components/chat/new-message/use-open-dm";

interface PickerState {
  readonly active: number;
  readonly picked: readonly Member[];
  readonly query: string;
}

const EMPTY: PickerState = { active: 0, picked: [], query: "" };

export const useNewMessage = (onClose = closeNewMessage) => {
  const { conversations, me } = useChatDirectory();
  const service = useServiceLabel() ?? "Slack";
  const navigate = useNavigate();
  const open = useOpenDirectMessage();
  const [state, setState] = useState<PickerState>(EMPTY);
  const peopleQuery = usePeople("");
  const groupsQuery = useUsergroups();
  const people = peopleQuery.data ?? [];
  const groups = groupsQuery.data?.usergroups ?? [];
  const items = pickerItems(state.query, {
    channels: [...conversations.values()],
    groups,
    me,
    people,
    picked: state.picked,
  });
  const choose = (item: PickerItem) => {
    if (item.kind === "channel") {
      onClose();
      navigate({
        to: ".",
        search: patchChatSearch({
          kind: "conversation",
          conversationId: item.conversation.id,
          threadId: null,
        }),
      }).catch(() => undefined);
      return;
    }
    const added = item.kind === "person" ? [item.member] : item.adds;
    setState((current) => ({
      active: 0,
      query: "",
      picked: withRecipients(current.picked, added),
    }));
  };
  const submit = () => {
    if (state.picked.length === 0 || open.isPending) {
      return;
    }
    open.mutate(
      state.picked.map((member) => member.externalId),
      { onSuccess: onClose }
    );
  };
  const onKey = (key: string) => {
    const handlers: Readonly<Record<string, () => boolean>> = {
      ArrowDown: () => {
        setState((current) => ({
          ...current,
          active: Math.min(current.active + 1, Math.max(items.length - 1, 0)),
        }));
        return true;
      },
      ArrowUp: () => {
        setState((current) => ({
          ...current,
          active: Math.max(current.active - 1, 0),
        }));
        return true;
      },
      Enter: () => {
        const item = items[state.active];
        if (item === undefined) {
          submit();
        } else {
          choose(item);
        }
        return true;
      },
      Backspace: () => {
        if (state.query !== "") {
          return false;
        }
        setState((current) => ({
          ...current,
          picked: current.picked.slice(0, -1),
        }));
        return true;
      },
    };
    return handlers[key]?.() ?? false;
  };
  return {
    active: state.active,
    directoryError: peopleQuery.error ?? groupsQuery.error,
    loading: peopleQuery.isPending || groupsQuery.isPending,
    retryDirectory: () => {
      peopleQuery.refetch().catch(() => undefined);
      groupsQuery.refetch().catch(() => undefined);
    },
    choose,
    items,
    onKey,
    error: open.isError ? failureReason(open.error, service) : null,
    opening: open.isPending,
    picked: state.picked,
    query: state.query,
    remove: (member: Member) =>
      setState((current) => ({
        ...current,
        picked: current.picked.filter(
          (entry) => entry.externalId !== member.externalId
        ),
      })),
    setQuery: (query: string) =>
      setState((current) => ({ ...current, active: 0, query })),
    submit,
  };
};
