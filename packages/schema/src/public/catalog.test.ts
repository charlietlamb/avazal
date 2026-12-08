import { describe, expect, test } from "bun:test";
import { asksFirst } from "@avazal/agent-api/asks-first";
import { HttpApi } from "@effect/platform";
import { Option } from "effect";
import { isTargetScope } from "../agents/agent-scopes";
import {
  agentOperations,
  operationName,
  operationNamed,
  type PublicOperation,
  personTools,
  publicOperations,
  triggerTools,
} from "./catalog";
import { PublicConversation } from "./conversations";
import { PublicDocument } from "./documents";
import {
  approvalPath,
  isApprovalPath,
  operationOf,
  RUN_STATUS_PATH,
} from "./endpoints";
import { PublicEvent } from "./events";
import { PublicList } from "./lists";
import { PublicMessage } from "./messages";
import { PublicApi } from "./public-api";
import { PublicTask } from "./tasks";

const CONCEPTS = [
  "me",
  "accounts",
  "settings",
  "search",
  "inbox",
  "conversations",
  "messages",
  "reactions",
  "emoji",
  "comments",
  "links",
  "shares",
  "notifications",
  "files",
  "people",
  "lists",
  "tasks",
  "documents",
  "events",
  "triggers",
  "runs",
  "asks",
];

const OPERATIONS = [
  "accounts_list",
  "asks_list",
  "asks_reply",
  "asks_update",
  "comments_create",
  "comments_list",
  "conversations_create",
  "conversations_get",
  "conversations_list",
  "conversations_update",
  "documents_create",
  "documents_delete",
  "documents_get",
  "documents_list",
  "documents_publish",
  "documents_revisions",
  "documents_save",
  "documents_update",
  "emoji_list",
  "events_create",
  "events_find_time",
  "events_get",
  "events_list",
  "events_update",
  "files_create",
  "files_delete",
  "files_get",
  "files_list",
  "inbox_next",
  "links_create",
  "links_delete",
  "links_list",
  "links_update",
  "lists_create",
  "lists_get",
  "lists_list",
  "me_get",
  "me_update",
  "messages_create",
  "messages_delete",
  "messages_get",
  "messages_list",
  "messages_send",
  "messages_update",
  "notifications_create",
  "people_get",
  "people_list",
  "people_update",
  "reactions_create",
  "reactions_delete",
  "runs_answer",
  "runs_ask",
  "runs_create",
  "runs_update",
  "search_query",
  "search_resolve",
  "settings_get",
  "settings_update",
  "shares_get",
  "shares_update",
  "tasks_create",
  "tasks_delete",
  "tasks_get",
  "tasks_list",
  "tasks_update",
  "triggers_create",
  "triggers_delete",
  "triggers_describe",
  "triggers_get",
  "triggers_list",
  "triggers_run",
  "triggers_update",
];

const SCOPE_AND_RISK: Readonly<Record<string, string>> = {
  accounts_list: "null read",
  asks_list: "automations:read read",
  asks_reply: "automations:write outward",
  asks_update: "automations:write inApp",
  comments_create: "write(tasks,documents) outward",
  comments_list: "read(tasks,documents) read",
  conversations_create: "messages:write outward",
  conversations_get: "messages:read read",
  conversations_list: "messages:read read",
  conversations_update: "messages:write outward",
  documents_create: "documents:write outward",
  documents_delete: "documents:write inApp",
  documents_get: "documents:read read",
  documents_list: "documents:read read",
  documents_publish: "documents:write outward",
  documents_revisions: "documents:read read",
  documents_save: "null inApp",
  documents_update: "documents:write inApp",
  emoji_list: "messages:read read",
  events_create: "events:write outward",
  events_find_time: "events:read read",
  events_get: "events:read read",
  events_list: "events:read read",
  events_update: "events:write outward",
  files_create: "messages:write inApp",
  files_delete: "messages:write inApp",
  files_get: "messages:read read",
  files_list: "messages:read read",
  inbox_next: "messages:read read",
  links_create: "write(messages,tasks,documents) outward",
  links_delete: "write(messages,tasks,documents) outward",
  links_list: "read(messages,tasks,documents) read",
  links_update: "write(messages,tasks,documents) outward",
  lists_create: "tasks:write outward",
  lists_get: "tasks:read read",
  lists_list: "tasks:read read",
  me_get: "null read",
  me_update: "people:write outward",
  messages_create: "messages:write outward",
  messages_delete: "messages:write outward",
  messages_get: "messages:read read",
  messages_list: "messages:read read",
  messages_send: "messages:send outward",
  messages_update: "messages:write outward",
  notifications_create: "automations:write inApp",
  people_get: "people:read read",
  people_list: "people:read read",
  people_update: "people:write inApp",
  reactions_create: "write(messages) outward",
  reactions_delete: "write(messages) outward",
  runs_answer: "null inApp",
  runs_ask: "null inApp",
  runs_create: "automations:write inApp",
  runs_update: "null inApp",
  search_query: "search:read read",
  search_resolve: "search:read read",
  settings_get: "settings:read read",
  settings_update: "settings:write inApp",
  shares_get: "read(documents,tasks,automations) read",
  shares_update: "write(documents,tasks,automations) outward",
  tasks_create: "tasks:write outward",
  tasks_delete: "tasks:write outward",
  tasks_get: "tasks:read read",
  tasks_list: "tasks:read read",
  tasks_update: "tasks:write outward",
  triggers_create: "automations:write inApp",
  triggers_delete: "automations:write inApp",
  triggers_describe: "automations:write inApp",
  triggers_get: "automations:read read",
  triggers_list: "automations:read read",
  triggers_run: "automations:write inApp",
  triggers_update: "automations:write inApp",
};

const RESOURCES: Readonly<Record<string, string>> = {
  conversations_get: "conversations",
  documents_get: "documents",
  events_get: "events",
  files_get: "files",
  lists_get: "lists",
  messages_get: "messages",
  people_get: "people",
  tasks_get: "tasks",
  triggers_get: "triggers",
};

const TRIGGER_WRITES = [
  "messages_create",
  "runs_update",
  "runs_ask",
  "documents_save",
];

const ASK_FIRST = [
  "asks_reply",
  "triggers_delete",
  "triggers_run",
  "triggers_update",
];

const REMOVED = [
  "threads_list",
  "chat_send",
  "mail_send",
  "todos_mine",
  "canvases_get",
  "work_get",
  "linear_issue",
  "drafts_send",
  "outbox_list",
  "attachments_upload",
  "refs_resolve",
  "owed_mark",
  "tracking_claim",
  "tracking_link",
  "tracking_start",
  "tracking_send",
  "asks_decide",
  "triggers_set_enabled",
  "triggers_remove",
  "conversations_link",
  "documents_operation",
  "messages_react",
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

const scopeOf = ({ scope }: PublicOperation) => {
  if (scope === null) {
    return "null";
  }
  return isTargetScope(scope)
    ? `${scope.access}(${scope.concepts.join(",")})`
    : scope;
};

const named = (name: string) => Option.getOrThrow(operationNamed(name));

const namesOf = (operations: readonly PublicOperation[]) =>
  operations.map(({ name }) => name).toSorted();

const jsonOf = (value: unknown) => JSON.stringify(value);

describe("public catalog", () => {
  test("the catalog is 72 operations in 22 concepts", () => {
    expect(namesOf(publicOperations())).toEqual(OPERATIONS);
    expect(OPERATIONS).toHaveLength(72);
    expect(
      new Set(
        publicOperations().map(({ path }) => operationOf(path).split(".")[0])
      )
    ).toEqual(new Set(CONCEPTS));
    expect(CONCEPTS).toHaveLength(22);
  });

  test("every endpoint has its own operation name", () => {
    const paths = endpointPaths();
    const names = paths.map(operationName);
    expect(new Set(names).size).toBe(names.length);
    expect(paths).toContain(RUN_STATUS_PATH);
    expect(namesOf(publicOperations())).toEqual(
      paths
        .filter((path) => path !== RUN_STATUS_PATH && !isApprovalPath(path))
        .map(operationName)
        .toSorted()
    );
  });

  test("credential-only approvals are HTTP endpoints but not general-purpose tools", () => {
    const paths = endpointPaths();
    for (const action of ["create", "status", "withdraw"] as const) {
      const path = approvalPath(action);
      expect(paths).toContain(path);
      const name = operationName(path);
      expect(Option.isNone(operationNamed(name))).toBe(true);
      expect(personTools()).not.toContain(name);
      expect(triggerTools()).not.toContain(name);
    }
  });

  test("operations from the provider-shaped surface are gone, with no aliases", () => {
    for (const name of REMOVED) {
      expect(Option.isNone(operationNamed(name))).toBe(true);
    }
  });

  test("every operation declares its scope and risk", () => {
    const actual = Object.fromEntries(
      publicOperations().map((operation) => [
        operation.name,
        `${scopeOf(operation)} ${operation.risk}`,
      ])
    );
    expect(actual).toEqual(SCOPE_AND_RISK);
  });

  test("only credential-level and run operations take no scope", () => {
    expect(
      namesOf(publicOperations().filter(({ scope }) => scope === null))
    ).toEqual([
      "accounts_list",
      "documents_save",
      "me_get",
      "runs_answer",
      "runs_ask",
      "runs_update",
    ]);
  });

  test("shared sub-resources need the scope of their target's concept", () => {
    for (const name of ["comments_list", "links_list", "shares_get"]) {
      expect(named(name).risk).toBe("read");
    }
    expect(named("reactions_create").scope).toEqual({
      access: "write",
      concepts: ["messages"],
    });
    expect(named("comments_list").scope).toEqual({
      access: "read",
      concepts: ["tasks", "documents"],
    });
    expect(named("links_create").scope).toEqual({
      access: "write",
      concepts: ["messages", "tasks", "documents"],
    });
    expect(named("shares_update").scope).toEqual({
      access: "write",
      concepts: ["documents", "tasks", "automations"],
    });
  });

  test("a read-scoped operation reads and a write-scoped one never does", () => {
    for (const operation of publicOperations()) {
      const scope = scopeOf(operation);
      if (scope.endsWith(":read") || scope.startsWith("read(")) {
        expect(operation.risk, operation.name).toBe("read");
      }
      if (scope.endsWith(":write") || scope.endsWith(":send")) {
        expect(operation.risk, operation.name).not.toBe("read");
      }
    }
  });

  test("chat and email share the messages scopes", () => {
    for (const name of [
      "conversations_get",
      "conversations_list",
      "messages_get",
      "messages_list",
      "files_get",
      "emoji_list",
      "inbox_next",
    ]) {
      expect(named(name).scope).toBe("messages:read");
    }
    for (const name of [
      "conversations_create",
      "conversations_update",
      "messages_create",
      "messages_update",
      "messages_delete",
    ]) {
      expect(named(name).scope).toBe("messages:write");
    }
    expect(named("messages_send").scope).toBe("messages:send");
  });

  test("messages_create is outward unless it only saves a draft", () => {
    expect(named("messages_create")).toMatchObject({
      risk: "outward",
      inAppWhen: "draft",
    });
    expect(
      publicOperations().filter(({ inAppWhen }) => inAppWhen !== null)
    ).toHaveLength(1);
  });

  test("every list operation is paginated and takes a cursor", () => {
    const lists = publicOperations().filter(({ path }) =>
      path.endsWith(".list")
    );
    expect(lists.length).toBeGreaterThan(10);
    for (const operation of lists) {
      expect(operation.paginated, operation.name).toBe(true);
    }
    for (const operation of publicOperations().filter(
      ({ paginated }) => paginated
    )) {
      expect(
        Object.keys(operation.inputSchema.properties ?? {}),
        operation.name
      ).toContain("cursor");
      expect(
        Object.keys(operation.outputSchema?.properties ?? {}),
        operation.name
      ).toContain("nextCursor");
    }
    expect(
      namesOf(publicOperations().filter(({ paginated }) => paginated))
    ).toEqual(
      expect.arrayContaining([
        "search_query",
        "asks_list",
        "documents_revisions",
      ])
    );
  });

  test("get operations that name an object are resources, nothing else is", () => {
    expect(
      Object.fromEntries(
        publicOperations()
          .filter(({ resource }) => resource !== null)
          .map(({ name, resource }) => [name, resource])
      )
    ).toEqual(RESOURCES);
  });

  test("conversations and messages carry a url wherever they are returned", () => {
    for (const fields of [
      PublicConversation.fields,
      PublicMessage.fields,
      PublicTask.fields,
      PublicList.fields,
      PublicDocument.fields,
      PublicEvent.fields,
    ]) {
      expect(Object.keys(fields)).toEqual(
        expect.arrayContaining(["id", "url"])
      );
    }
    for (const [name, item] of [
      ["conversations_get", "PublicConversation"],
      ["conversations_list", "PublicConversation"],
      ["messages_get", "PublicMessage"],
      ["messages_list", "PublicMessage"],
    ] as const) {
      expect(jsonOf(named(name).outputSchema), name).toContain(item);
    }
  });

  test("documents return their publish state, so no operation asks for it", () => {
    expect(Object.keys(PublicDocument.fields)).toContain("publish");
    expect(
      Object.keys(named("documents_get").inputSchema.properties ?? {})
    ).toContain("operationId");
    expect(Option.isNone(operationNamed("documents_operation"))).toBe(true);
  });

  test("public messages carry a markdown rendering", () => {
    expect(Object.keys(PublicMessage.fields)).toContain("markdown");
  });

  test("every operation describes itself", () => {
    for (const operation of publicOperations()) {
      expect(operation.description.length, operation.name).toBeGreaterThan(30);
      expect(operation.inputSchema.type).toBe("object");
    }
  });
});

describe("tool rules", () => {
  test("only runs_answer is person-only, and no agent or run gets it", () => {
    expect(
      namesOf(publicOperations().filter(({ personOnly }) => personOnly))
    ).toEqual(["runs_answer"]);
    expect(namesOf(agentOperations())).not.toContain("runs_answer");
    expect(personTools()).not.toContain("runs_answer");
    expect(triggerTools()).not.toContain("runs_answer");
    expect(personTools()).toContain("runs_ask");
  });

  test("a person's run gets every read and in-app operation, never an outward one", () => {
    const expected = agentOperations()
      .filter(({ risk }) => risk === "read" || risk === "inApp")
      .map(({ name }) => name)
      .toSorted();
    expect(personTools().toSorted()).toEqual(expected);
    for (const { name } of publicOperations().filter(
      ({ risk }) => risk === "outward"
    )) {
      expect(personTools()).not.toContain(name);
    }
  });

  test("a trigger run gets every read plus the four it may write", () => {
    const reads = agentOperations()
      .filter(({ risk }) => risk === "read")
      .map(({ name }) => name);
    expect(triggerTools().toSorted()).toEqual(
      [...reads, ...TRIGGER_WRITES].toSorted()
    );
  });

  test("no trigger run gets a person-only or ask-first operation", () => {
    for (const operation of publicOperations()) {
      if (operation.personOnly || operation.askFirst) {
        expect(triggerTools(), operation.name).not.toContain(operation.name);
      }
    }
    for (const name of [
      "messages_send",
      "tasks_create",
      "documents_create",
      "files_delete",
      "asks_update",
      "runs_create",
      "triggers_create",
    ]) {
      expect(triggerTools()).not.toContain(name);
    }
  });

  test("the ask-first operations are known, and only reply can reach people", () => {
    const askFirst = publicOperations().filter(({ askFirst }) => askFirst);
    expect(namesOf(askFirst)).toEqual(ASK_FIRST);
    expect(namesOf(askFirst.filter(({ risk }) => risk === "outward"))).toEqual([
      "asks_reply",
    ]);
  });

  test("settings_update asks first only when it changes the assistant", () => {
    const settings = named("settings_update");
    expect(settings).toMatchObject({
      askFirst: false,
      askFirstWhen: "assistant",
    });
    expect(asksFirst(settings, { calendars: { shown: [] } })).toBe(false);
    expect(asksFirst(settings, { assistant: {} })).toBe(true);
    expect(
      publicOperations()
        .filter(({ askFirstWhen }) => askFirstWhen !== null)
        .map(({ name }) => name)
    ).toEqual(["settings_update"]);
  });

  test("asks_update and runs_create are in-app tools for a person's run, apart from asks_reply", () => {
    expect(named("asks_update")).toMatchObject({
      risk: "inApp",
      askFirst: false,
    });
    expect(named("runs_create")).toMatchObject({
      risk: "inApp",
      askFirst: false,
    });
    expect(personTools()).toEqual(
      expect.arrayContaining(["asks_update", "runs_create"])
    );
    expect(personTools()).not.toContain("asks_reply");
  });

  test("asks_update carries mark, claim and link, and runs_create starts an agent on an ask", () => {
    expect(
      Object.keys(named("asks_update").inputSchema.properties ?? {})
    ).toEqual(
      expect.arrayContaining(["id", "mark", "until", "claimed", "link"])
    );
    expect(
      Object.keys(named("runs_create").inputSchema.properties ?? {})
    ).toEqual(expect.arrayContaining(["ask", "agent"]));
    expect(jsonOf(named("runs_answer").inputSchema)).toContain('"decision"');
    expect(
      Object.keys(named("triggers_update").inputSchema.properties ?? {})
    ).toEqual(expect.arrayContaining(["id", "enabled"]));
  });
});
