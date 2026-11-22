import type { Storyboard } from "../steps";
import { aiDraft } from "./ai-draft";
import { commandMenu } from "./command-menu";
import { hero } from "./hero";
import { inboxTriage } from "./inbox-triage";
import { slackChat } from "./slack-chat";

export const STORYBOARDS: readonly Storyboard[] = [
  hero,
  inboxTriage,
  aiDraft,
  slackChat,
  commandMenu,
];
