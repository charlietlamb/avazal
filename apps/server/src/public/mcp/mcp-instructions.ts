import { DOCS_URL } from "@avazal/schema/public/docs";
import { API_PATH } from "@avazal/schema/public/endpoints";
import type { Me } from "@avazal/schema/public/me";
import type { ToolsetName } from "./toolset-name";

type McpIdentity = Me["identity"];

const TOOLSET_INSTRUCTIONS: Readonly<Record<ToolsetName, string>> = {
  workflow:
    "Each tool covers one job and picks the Avazal API operation it runs with its action or type field. Calls act as the member who created the API key, limited to the key's scopes.",
  operations: `Each tool is one call to the Avazal API (POST ${API_PATH}/<concept>.<verb>) and acts as the member who created the API key, limited to the key's scopes.`,
};
const INSTRUCTIONS = [
  "Avazal is a shared workspace for messages (Slack chat and email), tasks (Slack Lists and Linear), documents (Avazal docs and Slack canvases), calendar events, people and automations. Slack, Gmail, Linear, GitHub and Google Calendar are sources behind those concepts.",
  "Start with search_query to find anything by keyword, or conversations_list, tasks_list and documents_list to browse. Every object has one id, such as chcv_x (a channel), chcv_x@<ts> (a message), mthr_ (an email thread), chcv_x/<file>/<item> (a list item), ENG-123 (a Linear issue) or doc_, and a url that opens it.",
  "List tools return items and nextCursor. Pass nextCursor back as cursor for the next page; null means the last page.",
  "When someone pastes a link (a Slack message, thread, List or canvas, a Linear issue or an avazal.com link), call search_resolve, then read what it points to by its id.",
  "Records are also readable as resources: avazal://<concept>/{id}, for example avazal://tasks/{id} or avazal://documents/{id}.",
  "Tools marked destructive reach people or systems outside Avazal (such as messages_create without draft, and messages_send) and act immediately; confirm with the user first.",
  "In a run Avazal handed to you, save pages, screenshots, reports and files you make with documents_save, finish with runs_update, and call runs_ask with an action before any destructive tool.",
  `Guides, scopes and every tool are documented at ${DOCS_URL}.`,
];

const identityInstructions = (identity: NonNullable<McpIdentity>) => [
  `You post as ${identity.name} (@${identity.handle}). People prompt you by writing @${identity.handle} in Slack; call inbox_next to wait for prompts and reply with messages_create, passing the prompt's thread.`,
  identity.instructions,
];

export const instructionsFor = (
  toolsetName: ToolsetName,
  identity: McpIdentity
) =>
  [
    TOOLSET_INSTRUCTIONS[toolsetName],
    ...INSTRUCTIONS,
    ...(identity === null ? [] : identityInstructions(identity)),
  ]
    .filter((line) => line !== "")
    .join("\n");
