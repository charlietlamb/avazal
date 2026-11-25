import type { Storyboard } from "../steps";
import { agents } from "./agents";
import { aiDraft } from "./ai-draft";
import { canvasFiles } from "./canvas-files";
import { commandMenu } from "./command-menu";
import { hero } from "./hero";
import { inboxTriage } from "./inbox-triage";
import { liveEmail } from "./live-email";
import { liveSlack } from "./live-slack";
import { slackChat } from "./slack-chat";
import { todoLists } from "./todo-lists";

export const STORYBOARDS: readonly Storyboard[] = [
  hero,
  inboxTriage,
  aiDraft,
  liveEmail,
  slackChat,
  liveSlack,
  agents,
  todoLists,
  canvasFiles,
  commandMenu,
];
