import { isSlackAgentThread } from "@avazal/schema/agents/runs/run";
import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useLayoutEffect, useRef, useState } from "react";
import { useComposerAgent } from "@/agents/composer/use-composer-agent";
import { useSteer } from "@/agents/composer/use-steer";
import { useSlackCommand } from "@/chat/commands/slack-commands";
import { useShareSnippet } from "@/chat/composer/attachments/use-share-snippet";
import { useDraftSync } from "@/chat/composer/drafts/use-draft-sync";
import { useThreadFocus } from "@/chat/composer/editor/thread-focus";
import {
  type ComposerSubmission,
  useComposerEngine,
} from "@/chat/composer/editor/use-composer-engine";
import { useAbsentAgents } from "@/chat/composer/mentions/use-absent-agents";
import { useChatWrite } from "@/chat/composer/sending/chat-write";
import {
  broadcastsOf,
  slashCommandOf,
} from "@/chat/composer/sending/send-checks";
import { useChatSend } from "@/chat/composer/sending/use-chat-send";
import { useScheduled } from "@/chat/composer/sending/use-scheduled";
import { conversationTitle, isDirect } from "@/chat/directory/chat-directory";
import { useTypingSignal } from "@/chat/realtime/use-realtime";
import { useSurfaceCommand } from "@/chat/surfaces/use-surface-command";
import type { ConversationComposerValue } from "@/components/chat/composer/variants/conversation-composer-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { slackFailureLine } from "@/lib/desktop/ask-slack";

const IGNORE = () => undefined;
const STEER_PLACEHOLDER = "Steer the run…";

const refusedSlashCommand = (content: RichText) => {
  const command = slashCommandOf(content);
  if (command !== null) {
    toast.error({
      id: "slash-command",
      title: "Slash commands aren't supported in Avazal yet",
      detail: `Open Slack to run ${command}. Start with a space to send it as text.`,
    });
  }
  return command !== null;
};

export function useConversationComposerSetup({
  autoFocus = true,
  conversation,
  onEditLast,
  placeholder,
  threadRootId,
}: {
  readonly autoFocus?: boolean;
  readonly conversation: Conversation;
  readonly onEditLast?: () => void;
  readonly placeholder: string;
  readonly threadRootId: ExternalId | null;
}) {
  const { seed } = useChatWrite();
  const { members } = useChatDirectory();
  const chat = useChatSend(conversation);
  const offerAbsentAgents = useAbsentAgents(conversation);
  const scheduled = useScheduled(conversation, threadRootId);
  const share = useShareSnippet(conversation, threadRootId, chat);
  const target = threadRootId === null ? "stream" : "thread";
  const ownSeed = seed?.target === target ? seed : null;
  const restore = useRef<(content: RichText) => void>(IGNORE);
  const draft = useDraftSync(conversation, threadRootId, restore);
  const typing = useTypingSignal(conversation, threadRootId);
  const [held, setHeld] = useState<ComposerSubmission | null>(null);
  const agent = useComposerAgent(conversation.id, threadRootId);
  const steer = useSteer();
  const runCommand = useSlackCommand(conversation, threadRootId);
  const surface = useSurfaceCommand(conversation, threadRootId);
  const deliver = (submission: ComposerSubmission) => {
    const pick = agent.start?.pick;
    chat.send({
      conversationId: conversation.id,
      threadRootId,
      broadcast: submission.alsoSend,
      content: submission.content,
      files: submission.files,
      ...(pick === undefined ? {} : { run: pick }),
    });
    if (pick === undefined) {
      offerAbsentAgents(submission.content);
    } else {
      agent.started(pick);
    }
  };
  const composer = useComposerEngine({
    agent: agent.binding,
    attach: true,
    attachments: ownSeed === null ? draft.attachments : undefined,
    autoFocus: autoFocus && threadRootId === null,
    conversation,
    initial: draft.initial,
    label: placeholder,
    mode:
      threadRootId === null
        ? { kind: "new" }
        : { kind: "thread", rootId: threadRootId, alsoSend: false },
    onBlur: () => {
      draft.flush();
      agent.actions.close();
    },
    onChange: (content) => {
      draft.changed(content);
      typing(content);
      surface.changed(content);
      agent.actions.close();
    },
    onEditLast,
    onSubmit: (submission) => {
      const created = surface.submit(submission.content, restore.current);
      if (created !== null) {
        return created;
      }
      const command = slashCommandOf(submission.content);
      if (command !== null && runCommand !== null) {
        runCommand(submission.content).catch((error: unknown) => {
          toast.error({
            id: "slash-command",
            title: `Couldn't run ${command}`,
            detail: slackFailureLine(error) ?? "",
          });
          restore.current(submission.content);
        });
        return "sent";
      }
      if (refusedSlashCommand(submission.content)) {
        return "held";
      }
      const steering = agent.steer;
      if (
        steering !== undefined &&
        (steering.access === "mirror" || !isSlackAgentThread(steering.source))
      ) {
        const steered = steer(steering, submission.content);
        if (steered === "sent" && steering.access !== "mirror") {
          deliver(submission);
        }
        return steered;
      }
      if (
        agent.start !== undefined &&
        plainText(submission.content).trim() === ""
      ) {
        return "held";
      }
      if (broadcastsOf(submission.content).length > 0) {
        setHeld(submission);
        return "held";
      }
      deliver(submission);
      return "sent";
    },
    placeholder: agent.steer === undefined ? placeholder : STEER_PLACEHOLDER,
    seed: ownSeed,
  });
  useThreadFocus(threadRootId, composer.focus);
  useLayoutEffect(() => {
    restore.current = composer.restore;
  }, [composer.restore]);

  const schedule = (sendAt: Date) => {
    const content = composer.read();
    if (!composer.state.ready || refusedSlashCommand(content)) {
      return;
    }
    scheduled
      .schedule({
        content,
        sendAt,
        fileIds: composer.files().map((file) => file.fileId),
        ...(threadRootId === null ? {} : { threadRootId }),
      })
      .then(composer.reset, IGNORE);
  };

  const sendScheduledNow = (item: ScheduledMessage) =>
    item.threadUnknown === true
      ? Promise.resolve()
      : scheduled.cancel(item).then(
          () =>
            chat.send({
              conversationId: conversation.id,
              threadRootId: item.threadRootId,
              broadcast: false,
              content: item.content,
              files: [],
            }),
          IGNORE
        );

  const title = conversationTitle(conversation, members);

  const value: ConversationComposerValue = {
    state: {
      picking: ownSeed?.picking ?? false,
      scheduled: scheduled.scheduled,
      scheduleEnabled: scheduled.enabled,
      scheduling: scheduled.pending,
      shareFailed: share.error !== null,
      sharing: share.isPending,
      list: surface.list,
      surface: surface.request,
      surfaceOptions: surface.options,
    },
    actions: {
      chooseSurface: surface.choose,
      cancelScheduled: (item) => {
        scheduled.cancel(item).catch(IGNORE);
      },
      editScheduled: (item) => {
        if (item.threadUnknown === true) {
          return;
        }
        scheduled
          .cancel(item)
          .then(() => composer.actions.load(item.content), IGNORE);
      },
      schedule,
      sendScheduledNow: (item) => {
        sendScheduledNow(item).catch(IGNORE);
      },
      share: (snippet) =>
        share.mutate(snippet, {
          onSuccess: () => composer.actions.openDialog("none"),
        }),
    },
    meta: {
      alsoSendLabel: isDirect(conversation)
        ? `Also send to ${title}`
        : `Also send to #${title}`,
      threadRootId,
    },
  };
  return {
    agent: { state: agent.state, actions: agent.actions },
    composer,
    held,
    release: () => setHeld(null),
    sendHeld: (submission: ComposerSubmission) => {
      deliver(submission);
      composer.reset();
      setHeld(null);
    },
    value,
  };
}
