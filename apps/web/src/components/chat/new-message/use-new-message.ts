import type { Member } from "@avazal/schema/chat/chat";
import { useState } from "react";
import { closeNewMessage } from "@/chat/channels/new-message-dialog";
import {
  type PickerItem,
  pickerItems,
  withRecipients,
} from "@/chat/channels/new-message-picker";
import { useListCursor } from "@/chat/commands/use-list-cursor";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { usePeople, useUsergroups } from "@/chat/directory/use-directory-data";
import {
  conversationSearch,
  useChatNavigate,
} from "@/chat/view/use-chat-navigate";
import { useOpenDirectMessage } from "@/components/chat/new-message/use-open-dm";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";

export const useNewMessage = (onClose = closeNewMessage) => {
  const { conversations, me } = useChatDirectory();
  const service = useServiceLabel() ?? "Slack";
  const navigate = useChatNavigate();
  const open = useOpenDirectMessage("inline");
  const cursor = useListCursor();
  const [picked, setPicked] = useState<readonly Member[]>([]);
  const peopleQuery = usePeople("");
  const groupsQuery = useUsergroups();
  const people = peopleQuery.data ?? [];
  const groups = groupsQuery.data?.usergroups ?? [];
  const items = pickerItems(cursor.query, {
    channels: [...conversations.values()],
    groups,
    me,
    people,
    picked,
  });
  const choose = (item: PickerItem) => {
    if (item.kind === "channel") {
      onClose();
      navigate(conversationSearch(item.conversation.id));
      return;
    }
    const added = item.kind === "person" ? [item.member] : item.adds;
    cursor.setQuery("");
    setPicked((current) => withRecipients(current, added));
  };
  const submit = () => {
    if (picked.length === 0 || open.isPending) {
      return;
    }
    open.mutate(
      picked.map((member) => member.externalId),
      { onSuccess: onClose }
    );
  };
  const onKey = (key: string) => {
    const handlers: Readonly<Record<string, () => boolean>> = {
      Enter: () => {
        const item = items[cursor.active];
        if (item === undefined) {
          submit();
        } else {
          choose(item);
        }
        return true;
      },
      Backspace: () => {
        if (cursor.query !== "") {
          return false;
        }
        setPicked((current) => current.slice(0, -1));
        return true;
      },
    };
    return cursor.onKey(key, items.length) || (handlers[key]?.() ?? false);
  };
  return {
    active: cursor.active,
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
    picked,
    query: cursor.query,
    remove: (member: Member) =>
      setPicked((current) =>
        current.filter((entry) => entry.externalId !== member.externalId)
      ),
    setQuery: cursor.setQuery,
    submit,
  };
};
