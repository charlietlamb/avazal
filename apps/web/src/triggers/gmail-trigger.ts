import { GMAIL_RESULT } from "@avazal/ledger/schema/trigger";
import type { PromptValue } from "@/prompt/prompt-dom";
import type { ReportRoute } from "@/triggers/trigger-model";

export const NEW_INBOX_MAIL = "New inbox mail";

export const IN_AVAZAL_LABEL = "In Avazal";

export const IN_AVAZAL = { _tag: "InAvazal" } as const satisfies ReportRoute;

export const GMAIL_PROMPT: PromptValue = { text: GMAIL_RESULT, refs: [] };
