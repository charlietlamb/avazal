import { describe, expect, test } from "bun:test";
import { publicOperations } from "@avazal/schema/public/catalog";
import {
  parseUri,
  resourceTemplates,
  uriOf,
  uriTemplateOf,
} from "../../src/public/mcp/mcp-resources";
import { agentTools } from "../../src/public/mcp/mcp-server";

const templates = resourceTemplates(publicOperations());

describe("mcp resources", () => {
  test("every get operation tagged as a resource becomes a template", () => {
    expect(templates.map(uriTemplateOf).toSorted()).toEqual([
      "avazal://canvases/{conversationId}/{fileId}",
      "avazal://contacts/{contactId}",
      "avazal://conversations/{conversationId}",
      "avazal://document-context/{id}",
      "avazal://document-revisions/{id}/{revisionId}",
      "avazal://documents/{id}",
      "avazal://drafts/{draftId}",
      "avazal://events/{eventId}",
      "avazal://linear-issues/{key}",
      "avazal://list-items/{conversationId}/{fileId}/{itemId}",
      "avazal://lists/{conversationId}/{fileId}",
      "avazal://meetings/{draftId}",
      "avazal://messages/{conversationId}/{messageId}",
      "avazal://people/{workspaceId}/{memberId}",
      "avazal://threads/{threadId}",
      "avazal://work-items/{conversationId}/{id}",
    ]);
    expect(new Set(templates.map(({ kind }) => kind)).size).toBe(
      templates.length
    );
  });

  test("a message uri reads messages_get with both ids", () => {
    const uri = uriOf("messages", "chcv_general", "1720000000.000100");

    expect(parseUri(uri, templates)).toMatchObject({
      template: { path: "/v1/messages.get" },
      args: { conversationId: "chcv_general", messageId: "1720000000.000100" },
    });
  });

  test("uris with the wrong number of ids or an unknown kind do not resolve", () => {
    expect(
      parseUri("avazal://messages/chcv_general", templates)
    ).toBeUndefined();
    expect(parseUri("avazal://messages/chcv_a//", templates)).toBeUndefined();
    expect(parseUri("avazal://secrets/1", templates)).toBeUndefined();
    expect(parseUri("https://avazal.com/o/doc_1", templates)).toBeUndefined();
  });

  test("a key only sees resources for the scopes it holds", () => {
    const kinds = resourceTemplates(agentTools(["chat:read"])).map(
      ({ kind }) => kind
    );

    expect(kinds.toSorted()).toEqual([
      "conversations",
      "list-items",
      "lists",
      "messages",
      "people",
      "work-items",
    ]);
  });
});
