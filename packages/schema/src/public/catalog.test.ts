import { describe, expect, test } from "bun:test";
import { HttpApi } from "@effect/platform";
import { Option } from "effect";
import {
  operationName,
  operationNamed,
  type PublicOperation,
  personTools,
  publicOperations,
  triggerTools,
} from "./catalog";
import { PublicApi } from "./public-api";

const DOCUMENT_WORK_LINEAR = /^(documents|work|linear|shares)_/;
const MAIL_AND_CALENDAR_ADDED = [
  "threads_save_draft",
  "threads_discard_draft",
  "threads_keep_draft",
  "threads_forward",
  "drafts_delete",
  "outbox_list",
  "outbox_cancel",
  "outbox_reschedule",
  "outbox_send_now",
  "attachments_upload",
  "attachments_get",
  "attachments_delete",
  "mailboxes_list",
  "mailboxes_senders",
  "drafting_get",
  "drafting_update",
  "calendars_select",
  "availability_get",
  "availability_update",
  "availability_find",
  "meetings_get",
  "meetings_book",
];

const MAIL_AND_CALENDAR_GROUPS = [
  "threads",
  "drafts",
  "outbox",
  "attachments",
  "mailboxes",
  "drafting",
  "events",
  "calendars",
  "availability",
  "meetings",
  "contacts",
];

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

  test("mail, calendar and scheduling actions from the app are operations", () => {
    const added = Object.fromEntries(
      publicOperations()
        .filter(({ name }) => MAIL_AND_CALENDAR_ADDED.includes(name))
        .map(({ name, scope, risk, paginated }) => [
          name,
          `${scope} ${risk}${paginated ? " paged" : ""}`,
        ])
    );

    expect(added).toEqual({
      threads_save_draft: "mail:write inApp",
      threads_discard_draft: "mail:write inApp",
      threads_keep_draft: "mail:write inApp",
      threads_forward: "mail:write inApp",
      drafts_delete: "mail:write inApp",
      outbox_list: "mail:read read paged",
      outbox_cancel: "mail:write inApp",
      outbox_reschedule: "mail:send outward",
      outbox_send_now: "mail:send outward",
      attachments_upload: "mail:write inApp",
      attachments_get: "mail:read read",
      attachments_delete: "mail:write inApp",
      mailboxes_list: "mail:read read paged",
      mailboxes_senders: "mail:read read",
      drafting_get: "mail:read read",
      drafting_update: "mail:write inApp",
      calendars_select: "calendar:write inApp",
      availability_get: "calendar:read read",
      availability_update: "calendar:write inApp",
      availability_find: "calendar:read read",
      meetings_get: "calendar:read read",
      meetings_book: "calendar:write outward",
    });
    expect(triggerTools()).toEqual(
      expect.arrayContaining(["attachments_get", "availability_find"])
    );
    expect(personTools()).not.toContain("meetings_book");
  });

  test("mail, calendar and contacts operations say where each id they take comes from", () => {
    const groups = MAIL_AND_CALENDAR_GROUPS.map((group) => `/v1/${group}.`);
    for (const operation of publicOperations()) {
      if (!groups.some((prefix) => operation.path.startsWith(prefix))) {
        continue;
      }
      const ids = (operation.inputSchema.required ?? []).filter((field) =>
        field.endsWith("Id")
      );
      for (const id of ids) {
        expect(`${operation.name}: ${operation.description}`).toContain(
          `${id} is`
        );
      }
    }
  });

  test("agents act in Slack chat, lists and todos with chat scopes", () => {
    const outward = [
      "conversations_create",
      "conversations_update",
      "conversations_join",
      "conversations_leave",
      "conversations_archive",
      "conversations_unarchive",
      "conversations_invite",
      "conversations_remove_member",
      "messages_unreact",
      "messages_delete",
      "messages_pin",
      "messages_unpin",
      "messages_forward",
      "messages_schedule",
      "messages_unschedule",
      "bookmarks_add",
      "bookmarks_update",
      "bookmarks_remove",
      "profile_set_status",
      "profile_set_dnd",
      "profile_set_presence",
      "profile_update",
      "lists_create",
      "lists_item_create",
      "lists_item_update",
      "lists_item_delete",
      "lists_item_comment",
      "todos_complete",
      "todos_assign",
    ];
    const inApp = [
      "conversations_close",
      "conversations_open_dm",
      "messages_mark_read",
      "messages_mark_unread",
      "messages_discard_draft",
      "later_save",
      "later_remove",
      "activity_done",
      "activity_undone",
    ];
    const reads = [
      "workspaces_emoji",
      "conversations_browse",
      "conversations_members",
      "conversations_link",
      "messages_drafts",
      "messages_scheduled",
      "messages_sent",
      "messages_threads",
      "later_list",
      "activity_list",
      "files_list",
      "pins_list",
      "bookmarks_list",
      "huddles_list",
      "people_list",
      "people_get",
      "usergroups_list",
      "lists_item_comments",
    ];
    const canvasWrites = [
      "canvases_create",
      "canvases_comment",
      "canvases_reply",
    ];
    const canvasReads = ["canvases_comments", "canvases_thread"];
    const shape = (names: readonly string[]) =>
      publicOperations()
        .filter(({ name }) => names.includes(name))
        .map(({ name, scope, risk }) => ({ name, scope, risk }))
        .toSorted((a, b) => a.name.localeCompare(b.name));
    const expected = (
      names: readonly string[],
      scope: PublicOperation["scope"],
      risk: PublicOperation["risk"]
    ) =>
      names
        .map((name) => ({ name, scope, risk }))
        .toSorted((a, b) => a.name.localeCompare(b.name));

    expect(shape(outward)).toEqual(expected(outward, "chat:write", "outward"));
    expect(shape(inApp)).toEqual(expected(inApp, "chat:write", "inApp"));
    expect(shape(reads)).toEqual(expected(reads, "chat:read", "read"));
    expect(shape(canvasWrites)).toEqual(
      expected(canvasWrites, "documents:write", "outward")
    );
    expect(shape(canvasReads)).toEqual(
      expected(canvasReads, "documents:read", "read")
    );
    expect(Option.getOrThrow(operationNamed("people_get"))).toMatchObject({
      resource: "people",
      paginated: false,
    });
    expect(triggerTools()).not.toContain("todos_complete");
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
      "messages_sent",
      "messages_threads",
      "later_list",
      "activity_list",
      "pins_list",
      "lists_item",
      "lists_item_comments",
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
