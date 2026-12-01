import { describe, expect, test } from "bun:test";
import { HttpApi } from "@effect/platform";
import {
  operationName,
  personTools,
  publicOperations,
  triggerTools,
} from "./catalog";
import { PublicApi } from "./public-api";

const DOCUMENT_WORK_LINEAR = /^(documents|work|linear|shares)_/;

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

  test("documents, work items and Linear are reachable with scope, risk and resource", () => {
    const shape = (names: readonly string[]): Record<string, unknown> =>
      Object.fromEntries(
        publicOperations()
          .filter(({ name }) => names.includes(name))
          .map(({ name, scope, risk, resource }) => [
            name,
            { scope, risk, resource },
          ])
      );
    const read = (scope: string, resource: string | null = null) => ({
      scope,
      risk: "read",
      resource,
    });
    const write = (scope: string, risk = "inApp") => ({
      scope,
      risk,
      resource: null,
    });

    expect(
      shape([
        "documents_context",
        "documents_history",
        "documents_revision",
        "documents_move",
        "documents_delete",
        "documents_restore",
        "documents_draft",
        "documents_resolve",
        "documents_publish",
        "documents_operation",
        "documents_refresh",
      ])
    ).toEqual({
      documents_context: read("documents:read", "document-context"),
      documents_history: read("documents:read"),
      documents_revision: read("documents:read", "document-revisions"),
      documents_move: write("documents:write"),
      documents_delete: write("documents:write"),
      documents_restore: write("documents:write"),
      documents_draft: write("documents:write"),
      documents_resolve: write("documents:write"),
      documents_publish: write("documents:write", "outward"),
      documents_operation: read("documents:read"),
      documents_refresh: read("documents:read"),
    });

    expect(
      shape([
        "work_get",
        "work_complete",
        "work_archive",
        "work_merge_rule",
        "work_candidates",
        "work_link",
        "work_choose_pull",
        "work_unlink",
        "work_attach",
        "work_detach",
      ])
    ).toEqual({
      work_get: read("chat:read", "work-items"),
      work_complete: write("chat:write", "outward"),
      work_archive: write("chat:write"),
      work_merge_rule: write("chat:write"),
      work_candidates: read("chat:read"),
      work_link: write("chat:write"),
      work_choose_pull: write("chat:write"),
      work_unlink: write("chat:write"),
      work_attach: write("chat:write"),
      work_detach: write("chat:write"),
    });

    expect(
      shape([
        "linear_status",
        "linear_teams",
        "linear_views",
        "linear_issues",
        "linear_issue",
        "linear_create",
        "linear_update",
        "linear_comments",
        "linear_comment",
      ])
    ).toEqual({
      linear_status: read("linear:read"),
      linear_teams: read("linear:read"),
      linear_views: read("linear:read"),
      linear_issues: read("linear:read"),
      linear_issue: read("linear:read", "linear-issues"),
      linear_create: write("linear:write", "outward"),
      linear_update: write("linear:write", "outward"),
      linear_comments: read("linear:read"),
      linear_comment: write("linear:write", "outward"),
    });

    expect(shape(["shares_get", "shares_enable", "shares_disable"])).toEqual({
      shares_get: read("documents:read"),
      shares_enable: write("documents:write", "outward"),
      shares_disable: write("documents:write", "outward"),
    });
  });

  test("every documents, work and Linear operation explains its ids", () => {
    for (const operation of publicOperations().filter(({ name }) =>
      DOCUMENT_WORK_LINEAR.test(name)
    )) {
      expect(operation.description.length).toBeGreaterThan(60);
    }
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
