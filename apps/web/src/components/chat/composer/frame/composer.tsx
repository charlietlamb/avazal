import { ComposerFrameSpacer } from "@avazal/ui/components/composer-frame/composer-frame-spacer";
import { ComposerAgent } from "@/components/chat/composer/agent/composer-agent";
import { ComposerAgentHeader } from "@/components/chat/composer/agent/composer-agent-header";
import { ComposerSend } from "@/components/chat/composer/agent/composer-send";
import { ComposerAttachments } from "@/components/chat/composer/attachments/composer-attachments";
import { ComposerAlsoSend } from "@/components/chat/composer/composer-also-send";
import { ComposerBody } from "@/components/chat/composer/frame/composer-body";
import { ComposerCard } from "@/components/chat/composer/frame/composer-card";
import { ComposerFooter } from "@/components/chat/composer/frame/composer-footer";
import { ComposerFrame } from "@/components/chat/composer/frame/composer-frame";
import { ComposerHeader } from "@/components/chat/composer/frame/composer-header";
import { ComposerHeaderAction } from "@/components/chat/composer/frame/composer-header-action";
import { ComposerHint } from "@/components/chat/composer/frame/composer-hint";
import { ComposerInput } from "@/components/chat/composer/frame/composer-input";
import { ComposerProvider } from "@/components/chat/composer/frame/composer-provider";
import { ComposerSchedule } from "@/components/chat/composer/schedule/composer-schedule";
import { ComposerScheduled } from "@/components/chat/composer/schedule/composer-scheduled";
import { ComposerWaiting } from "@/components/chat/composer/schedule/composer-waiting";
import { ComposerSuggestions } from "@/components/chat/composer/suggestions/composer-suggestions";
import { ComposerCancel } from "@/components/chat/composer/toolbar/composer-cancel";
import { ComposerEmoji } from "@/components/chat/composer/toolbar/composer-emoji";
import { ComposerLink } from "@/components/chat/composer/toolbar/composer-link";
import { ComposerMore } from "@/components/chat/composer/toolbar/composer-more";
import { ComposerPlus } from "@/components/chat/composer/toolbar/composer-plus";
import { ComposerSave } from "@/components/chat/composer/toolbar/composer-save";
import { ComposerSnippet } from "@/components/chat/composer/toolbar/composer-snippet";
import { ComposerSubmit } from "@/components/chat/composer/toolbar/composer-submit";
import { ComposerToolbar } from "@/components/chat/composer/toolbar/composer-toolbar";
import { ComposerEditCard } from "@/components/chat/composer/variants/composer-edit-card";
import { TypingIndicator } from "@/components/chat/stream/typing-indicator";

export const Composer = {
  Agent: ComposerAgent,
  AgentHeader: ComposerAgentHeader,
  AlsoSend: ComposerAlsoSend,
  Attachments: ComposerAttachments,
  Body: ComposerBody,
  Cancel: ComposerCancel,
  Card: ComposerCard,
  EditCard: ComposerEditCard,
  Emoji: ComposerEmoji,
  Footer: ComposerFooter,
  Frame: ComposerFrame,
  Header: ComposerHeader,
  HeaderAction: ComposerHeaderAction,
  Hint: ComposerHint,
  Input: ComposerInput,
  Link: ComposerLink,
  More: ComposerMore,
  Plus: ComposerPlus,
  Provider: ComposerProvider,
  Save: ComposerSave,
  Schedule: ComposerSchedule,
  Scheduled: ComposerScheduled,
  Send: ComposerSend,
  Snippet: ComposerSnippet,
  Spacer: ComposerFrameSpacer,
  Submit: ComposerSubmit,
  Suggestions: ComposerSuggestions,
  Toolbar: ComposerToolbar,
  Typing: TypingIndicator,
  Waiting: ComposerWaiting,
};
