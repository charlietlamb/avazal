import type { AgentScope } from "@avazal/schema/agents/agent-scopes";

const RESOURCE_SCHEME = "avazal";

export interface McpResourceTemplate {
  readonly description: string;
  readonly kind: string;
  readonly param: string;
  readonly path: string;
  readonly scope: AgentScope;
  readonly title: string;
}

export const MCP_RESOURCE_TEMPLATES: readonly McpResourceTemplate[] = [
  {
    kind: "threads",
    param: "threadId",
    path: "/v1/threads.get",
    scope: "mail:read",
    title: "Mail thread",
    description: "A mail thread with its messages, by mthr_ id.",
  },
  {
    kind: "conversations",
    param: "conversationId",
    path: "/v1/conversations.get",
    scope: "chat:read",
    title: "Chat conversation",
    description: "A channel or DM, by chcv_ id.",
  },
  {
    kind: "events",
    param: "eventId",
    path: "/v1/events.get",
    scope: "calendar:read",
    title: "Calendar event",
    description: "A calendar event with attendees and conferencing.",
  },
  {
    kind: "contacts",
    param: "contactId",
    path: "/v1/contacts.get",
    scope: "contacts:read",
    title: "Contact",
    description: "A contact with recent interactions, by cnt_ id.",
  },
  {
    kind: "documents",
    param: "id",
    path: "/v1/documents.get",
    scope: "documents:read",
    title: "Document",
    description: "A document's content as markdown, or a folder, by doc_ id.",
  },
];

export const uriTemplateOf = (template: McpResourceTemplate) =>
  `${RESOURCE_SCHEME}://${template.kind}/{${template.param}}`;

export const uriOf = (kind: string, id: string) =>
  `${RESOURCE_SCHEME}://${kind}/${encodeURIComponent(id)}`;

const RESOURCE_URI = new RegExp(`^${RESOURCE_SCHEME}://([a-z]+)/([^/]+)$`);

export const parseUri = (
  uri: string,
  templates: readonly McpResourceTemplate[]
) => {
  const match = RESOURCE_URI.exec(uri);
  const template = templates.find((entry) => entry.kind === match?.[1]);
  return match?.[2] === undefined || template === undefined
    ? undefined
    : { template, id: decodeURIComponent(match[2]) };
};
