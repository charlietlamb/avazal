import { describe, expect, test } from "bun:test";
import {
  parseUri,
  resourceTemplates,
  uriOf,
  uriTemplateOf,
} from "@avazal/agent-api/mcp-resources";
import { publicOperations } from "@avazal/schema/public/catalog";
import { agentTools } from "../../src/public/mcp/mcp-server";

const templates = resourceTemplates(publicOperations());

describe("mcp resources", () => {
  test("every get operation tagged as a resource becomes a template", () => {
    expect(templates.map(uriTemplateOf).toSorted()).toEqual([
      "avazal://conversations/{id}",
      "avazal://documents/{id}",
      "avazal://events/{id}",
      "avazal://files/{id}",
      "avazal://lists/{id}",
      "avazal://messages/{id}",
      "avazal://people/{id}",
      "avazal://tasks/{id}",
      "avazal://triggers/{id}",
    ]);
    expect(new Set(templates.map(({ kind }) => kind)).size).toBe(
      templates.length
    );
  });

  test("a message uri reads messages_get with its one id", () => {
    const uri = uriOf("messages", "chcv_general@1720000000.000100");

    expect(parseUri(uri, templates)).toMatchObject({
      template: { path: "/workspace/v1/messages.get" },
      args: { id: "chcv_general@1720000000.000100" },
    });
  });

  test("an id with slashes, such as a Slack List item, stays one id", () => {
    const uri = uriOf("tasks", "chcv_general/F123/Rec1");

    expect(parseUri(uri, templates)).toMatchObject({
      template: { path: "/workspace/v1/tasks.get" },
      args: { id: "chcv_general/F123/Rec1" },
    });
  });

  test("uris with the wrong number of ids or an unknown kind do not resolve", () => {
    expect(
      parseUri("avazal://messages/chcv_general/extra", templates)
    ).toBeUndefined();
    expect(parseUri("avazal://messages/", templates)).toBeUndefined();
    expect(parseUri("avazal://messages//", templates)).toBeUndefined();
    expect(parseUri("avazal://secrets/1", templates)).toBeUndefined();
    expect(parseUri("avazal://canvases/doc_1", templates)).toBeUndefined();
    expect(parseUri("https://avazal.com/o/doc_1", templates)).toBeUndefined();
  });

  test("a key only sees resources for the scopes it holds", () => {
    const kindsOf = (...scopes: Parameters<typeof agentTools>[0]) =>
      resourceTemplates(agentTools(scopes))
        .map(({ kind }) => kind)
        .toSorted();

    expect(kindsOf("messages:read")).toEqual([
      "conversations",
      "files",
      "messages",
    ]);
    expect(kindsOf("tasks:read", "people:read")).toEqual([
      "lists",
      "people",
      "tasks",
    ]);
    expect(kindsOf("messages:send")).toEqual([]);
  });
});
