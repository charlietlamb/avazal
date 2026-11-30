import { describe, expect, test } from "bun:test";
import { HttpApi } from "@effect/platform";
import {
  operationName,
  personTools,
  publicOperations,
  triggerTools,
} from "./catalog";
import { PublicApi } from "./public-api";

const endpointPaths = () => {
  const paths: string[] = [];
  HttpApi.reflect(PublicApi, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint }) => {
      paths.push(endpoint.path);
    },
  });
  return paths;
};

describe("public catalog", () => {
  test("every endpoint has its own operation name", () => {
    const names = endpointPaths().map(operationName);
    expect(new Set(names).size).toBe(names.length);
    expect(
      publicOperations()
        .map(({ name }) => name)
        .toSorted()
    ).toEqual(names.toSorted());
  });

  test("BD-013 asks_decide answers a run's ask in the app", () => {
    expect(
      publicOperations().find(({ name }) => name === "asks_decide")
    ).toMatchObject({ path: "/v1/asks.decide", risk: "inApp" });
  });

  test("the assistant reply send is tracking_send, apart from mail's drafts_send", () => {
    const names = publicOperations().map(({ name }) => name);
    expect(names).toContain("tracking_send");
    expect(names).toContain("drafts_send");
  });

  test("agents read Slack messages, lists, todos and canvases and open links", () => {
    const reads = publicOperations()
      .filter(({ name }) =>
        [
          "refs_resolve",
          "messages_get",
          "lists_list",
          "lists_get",
          "lists_item",
          "todos_mine",
          "canvases_list",
          "canvases_get",
        ].includes(name)
      )
      .map(({ name, scope, risk, paginated, resource }) => ({
        name,
        scope,
        risk,
        paginated,
        resource,
      }));

    expect(reads.toSorted((a, b) => a.name.localeCompare(b.name))).toEqual([
      {
        name: "canvases_get",
        scope: "documents:read",
        risk: "read",
        paginated: false,
        resource: "canvases",
      },
      {
        name: "canvases_list",
        scope: "documents:read",
        risk: "read",
        paginated: true,
        resource: null,
      },
      {
        name: "lists_get",
        scope: "chat:read",
        risk: "read",
        paginated: false,
        resource: "lists",
      },
      {
        name: "lists_item",
        scope: "chat:read",
        risk: "read",
        paginated: false,
        resource: "list-items",
      },
      {
        name: "lists_list",
        scope: "chat:read",
        risk: "read",
        paginated: true,
        resource: null,
      },
      {
        name: "messages_get",
        scope: "chat:read",
        risk: "read",
        paginated: false,
        resource: "messages",
      },
      {
        name: "refs_resolve",
        scope: "search:read",
        risk: "read",
        paginated: false,
        resource: null,
      },
      {
        name: "todos_mine",
        scope: "chat:read",
        risk: "read",
        paginated: true,
        resource: null,
      },
    ]);
    expect(triggerTools()).toEqual(
      expect.arrayContaining(["refs_resolve", "messages_get", "canvases_get"])
    );
  });

  test("public chat messages carry a markdown rendering", () => {
    const markdownIn = (name: string) =>
      JSON.stringify(
        publicOperations().find((operation) => operation.name === name)
          ?.outputSchema
      ).includes('"markdown"');

    for (const name of [
      "messages_list",
      "messages_get",
      "messages_replies",
      "messages_search",
      "lists_item",
    ]) {
      expect(markdownIn(name)).toBe(true);
    }
  });

  test("tracking_link is a person tool that never asks first, and no trigger run gets it", () => {
    const link = publicOperations().filter(
      ({ name }) => name === "tracking_link"
    );
    expect(link).toHaveLength(1);
    expect(link[0]?.askFirst).toBe(false);
    expect(personTools()).toContain("tracking_link");
    expect(triggerTools()).not.toContain("tracking_link");
  });
});
