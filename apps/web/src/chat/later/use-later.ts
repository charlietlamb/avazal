import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type {
  LaterItem,
  LaterKey,
  LaterPage,
  LaterState,
} from "@avazal/schema/chat/messages/saved";
import { SetSaved } from "@avazal/schema/desktop/slack/slack-personal-requests";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Data } from "effect";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import { chatKeys } from "@/chat/data/chat-keys";
import { conversationWithId } from "@/chat/directory/chat-directory";
import {
  applyLater,
  findLater,
  LATER_STATES,
  type LaterChange,
  type LaterPages,
  type LaterPatch,
} from "@/chat/later/later-cache";
import { type LaterRequest, slackSavedChanges } from "@/chat/later/later-slack";
import { messageKeyOf } from "@/chat/messages/message-key";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { laterQuery } from "@/chat/saved/saved-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { askSlack } from "@/lib/desktop/ask-slack";
import { DesktopRequired } from "@/lib/desktop/desktop-required";

class ConversationNotSynced extends Data.TaggedError("ConversationNotSynced")<{
  readonly message: string;
}> {}

const SLACK_ONLY_ON_DESKTOP =
  "Open the Avazal desktop app to change items saved in Slack";

export function useLater(workspaceId: ChatWorkspaceId | null) {
  const backend = useSavedBackend();
  const queryClient = useQueryClient();
  const { conversations } = useChatDirectory();
  const session = useSlackSession();
  useQuery(laterQuery(workspaceId, "in_progress", backend));
  const keyFor = (state: LaterState) => chatKeys.later(workspaceId, state);

  const pages = (): LaterPages => {
    const result: LaterPages = {};
    for (const state of LATER_STATES) {
      const page = queryClient.getQueryData<LaterPage>(keyFor(state));
      if (page !== undefined) {
        result[state] = page;
      }
    }
    return result;
  };

  const apply = (change: LaterChange) => {
    const next = applyLater(pages(), change);
    for (const state of LATER_STATES) {
      const page = next[state];
      if (page !== undefined) {
        queryClient.setQueryData(keyFor(state), page);
      }
    }
  };

  const ownerOf = (key: LaterKey) =>
    findLater(Object.values(pages()), key)?.source ?? null;

  const changeOf = (request: LaterRequest): LaterChange =>
    request.kind === "save"
      ? { kind: "save", message: request.message, savedAt: new Date() }
      : request;

  const keyOfRequest = (request: LaterRequest): LaterKey =>
    request.kind === "save" ? messageKeyOf(request.message) : request.key;

  const writeSlack = async (request: LaterRequest) => {
    const key = keyOfRequest(request);
    const changes = slackSavedChanges(request);
    if (changes.length === 0) {
      return false;
    }
    if (session === null) {
      if (request.kind !== "save" && request.owner === "slack") {
        throw new DesktopRequired({ message: SLACK_ONLY_ON_DESKTOP });
      }
      return false;
    }
    const conversation = conversationWithId(conversations, key.conversationId);
    if (conversation === undefined) {
      throw new ConversationNotSynced({
        message: "This conversation isn't synced from Slack",
      });
    }
    for (const change of changes) {
      await askSlack(
        session.call,
        new SetSaved({
          workspaceId: session.workspaceId,
          conversationId: conversation.externalId,
          messageId: key.messageId,
          change,
        })
      );
    }
    return true;
  };

  const run = async (request: LaterRequest) => {
    const inSlack = await writeSlack(request);
    switch (request.kind) {
      case "save":
        return backend.saveLater({
          ...messageKeyOf(request.message),
          ...(inSlack ? { source: "slack" as const } : {}),
        });
      case "set":
        return backend.saveLater({ ...request.key, ...request.patch });
      default:
        await backend.deleteLater(request.key);
        return null;
    }
  };

  const optimistic = optimisticMutation<LaterRequest, LaterItem | null>(
    queryClient,
    {
      run,
      scope: () => [chatKeys.later(workspaceId)],
      patch: (request) => apply(changeOf(request)),
    }
  );
  const mutation = useMutation({
    ...optimistic,
    meta: INLINE_ERRORS,
    onError: (error, request, snapshot) => {
      optimistic.onError(error, request, snapshot);
      toast.error({
        id: "chat-later",
        title: "Couldn't update Later",
        detail: error instanceof Error ? error.message : "",
      });
    },
    onSuccess: (item) => {
      if (item !== null) {
        apply({ kind: "server", item });
      }
    },
  });

  return {
    isSaved: (message: ChatMessage) =>
      findLater(Object.values(pages()), messageKeyOf(message)) !== undefined,
    save: (message: ChatMessage) => mutation.mutate({ kind: "save", message }),
    set: (key: LaterKey, patch: LaterPatch) =>
      mutation.mutate({ kind: "set", key, owner: ownerOf(key), patch }),
    remove: (key: LaterKey) =>
      mutation.mutate({ kind: "remove", key, owner: ownerOf(key) }),
  };
}
