import type { ApiOperation } from "@avazal/agent-api/api-operation";
import { makeCatalog } from "@avazal/agent-api/make-catalog";
import { Option } from "effect";
import type { LedgerScope } from "../schema/oauth-scopes";
import { API_PATH } from "./endpoints";
import { LedgerApi } from "./ledger-api";
import { scopeOf } from "./operation";

export type LedgerOperation = ApiOperation<LedgerScope | null>;

const MCP_TOOLS: Readonly<Record<string, string>> = {
  people_find:
    'Find who someone is by name or email, an actor key, or `me: true`. Returns up to 5 people; `match: "exact"` only for an applied join, yourself or a member\'s exact email, otherwise check the candidates.',
  timeline_get:
    "What a person or actor key has been working on: work items and loose subjects, each with its latest event, most recent first.",
  work_list:
    "Work items, most recently active first, with key, title, board state (todo to shipped) and people. Filter by board, person, text or time; page until nextCursor is null.",
  events_search:
    "What changed: events newest first, matching every query word, filtered by type, subject, actor, person, source or time range.",
  inbox_list:
    "Your asks in one group (needsYou, waiting or done) with why each is there and where to answer, plus counts of what needs you and what is waiting.",
  entities_get:
    'Open any reference another tool returned (event, subject, work, link, person, source or ask). Work shows its board state, members and waiting asks; events and links show tiers and citeable evidence. `format: "detailed"` adds text and URLs.',
};

export const { operationName, operationNamed, publicOperations } = makeCatalog(
  LedgerApi,
  { base: API_PATH, scope: scopeOf }
);

export const mcpOperations = (): readonly LedgerOperation[] =>
  Object.entries(MCP_TOOLS).flatMap(([name, description]) =>
    Option.match(operationNamed(name), {
      onNone: () => [],
      onSome: (operation) =>
        operation.personOnly || operation.risk !== "read"
          ? []
          : [{ ...operation, description, outputSchema: undefined }],
    })
  );
