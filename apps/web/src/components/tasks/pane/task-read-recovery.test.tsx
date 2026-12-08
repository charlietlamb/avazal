import { describe, expect, spyOn, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { DocumentId } from "@avazal/schema/documents/documents";
import type { TaskSource } from "@avazal/schema/tasks/tasks";
import { WorkItemId } from "@avazal/schema/tasks/work";
import { WorkCompletionRequestId } from "@avazal/schema/tasks/work-completion";
import type { WorkItemDetail } from "@avazal/schema/tasks/work-detail";
import {
  environmentManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { TaskDevelopment } from "@/components/tasks/pane/task-development";
import { TaskDocuments } from "@/components/tasks/pane/task-documents";
import {
  TasksContext,
  type TasksContextValue,
} from "@/components/tasks/tasks-context";
import { documentsQuery } from "@/documents/api/documents-queries";
import { ApiError } from "@/lib/network/api";
import { tasksKey } from "@/tasks/api/tasks-queries";
import { useMergeRule } from "@/tasks/api/use-merge-rule";
import { useTaskCompletion } from "@/tasks/api/use-task-completion";
import { workDetailQuery } from "@/tasks/api/work-detail";
import { renderHook, withDom } from "@/testing/render-hook";

const work = {
  id: WorkItemId.make("49299ced-8c75-4209-a1b5-79ccf11fe3a4"),
  key: "todo",
  mergeRule: { enabled: false, revision: 0 },
};
const ref = {
  _tag: "SlackList" as const,
  conversationId: ConversationId.make("chcv_test"),
  fileId: ExternalId.make("FTEST"),
};
const detail: WorkItemDetail = {
  source: {
    ref,
    fields: [],
    members: [],
    capabilities: { create: true, comments: "none" },
  },
  task: {
    id: ExternalId.make("I1"),
    values: {},
    createdAt: null,
    createdBy: null,
    updatedAt: null,
    comments: null,
    position: null,
    viewPositions: {},
  },
  completion: {
    version: 0,
    operation: null,
    automaticEnabled: false,
    writable: true,
    completed: false,
  },
  development: {
    kind: "branch",
    url: "https://github.com/test/repo/tree/private-branch",
    repository: "test/repo",
    branch: "private-branch",
    branchesDeleted: false,
    selectedPullId: null,
    pulls: [],
    version: 1,
  },
  documents: [
    { _tag: "Restricted", documentId: DocumentId.make("doc_private") },
  ],
  automation: work.mergeRule,
};
const sourceKey = tasksKey({ workspaceId: null, ...ref });
const source: TaskSource = {
  ...detail.source,
  title: "Private list",
  tasks: [{ ...detail.task, work }],
  link: null,
  views: [],
  defaultView: null,
};
const options = workDetailQuery(work.id, ref.conversationId);
const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

const harness = async (panes = false) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  client.setQueryData(options.queryKey, detail);
  client.setQueryData(sourceKey, source);
  client.setQueryData(documentsQuery().queryKey, []);
  const value = {
    source: { ref },
    conversation: { id: ref.conversationId },
  } as unknown as TasksContextValue;
  let host: HTMLDivElement | null = null;
  const wrap = (children: ReactNode) => (
    <QueryClientProvider client={client}>
      <TasksContext value={value}>
        <div
          ref={(node) => {
            host = node;
          }}
        >
          {children}
          {panes && <TaskDevelopment work={work} />}
          {panes && <TaskDocuments id={work.id} />}
        </div>
      </TasksContext>
    </QueryClientProvider>
  );
  const rendered = await renderHook(
    () => ({
      ...useTaskCompletion(work),
      merge: useMergeRule(work),
    }),
    wrap
  );
  const query = client.getQueryCache().find({ queryKey: options.queryKey });
  if (!query) {
    throw new Error("Expected the detail query.");
  }
  return {
    ...rendered,
    client,
    query,
    host: () => host,
    fail: async (error: Error) => {
      await act(() =>
        query.setState({ status: "error", error, errorUpdatedAt: Date.now() })
      );
      await settle();
    },
    dispose: async () => {
      await rendered.unmount();
      client.clear();
    },
  };
};

describe("todo detail read recovery", () => {
  test("a failed read replaces completion writes with retry and blocks retained callbacks", () =>
    withDom(async () => {
      const view = await harness();
      const toggle = view.current().toggle;
      const action = view.current().action;
      expect(toggle).toBeDefined();
      expect(view.current().label).toBe("Complete todo now");
      const fetch = spyOn(globalThis, "fetch");
      try {
        await view.fail(new Error("Malformed detail"));
        expect(view.current().toggle).toBeUndefined();
        expect(view.current().label?.startsWith("Retry")).toBe(true);
        expect(view.current().action?.disabled).toBe(true);
        expect(view.current().detail).toContain("Couldn’t check completion");
        await act(() => {
          toggle?.();
          action?.run();
        });
        await settle();
        expect(fetch).not.toHaveBeenCalled();
        await view.fail(new ApiError("/detail", 403));
        expect(view.current().completed).toBeUndefined();
        await act(() =>
          view.query.setState({
            status: "pending",
            data: undefined,
            error: null,
          })
        );
        await settle();
        expect(view.current().toggle).toBeUndefined();
        expect(view.current().action).toBeUndefined();
      } finally {
        fetch.mockRestore();
        await view.dispose();
      }
    }));

  test("preserves transient cached panes, disables stale writes, and redacts access loss", () =>
    withDom(async () => {
      const view = await harness(true);
      const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
        Response.json({
          ...detail,
          completion: { ...detail.completion, version: "malformed" },
        })
      );
      try {
        expect(view.host()?.textContent).toContain("private-branch");
        expect(view.host()?.textContent).toContain("Restricted document");
        await act(async () => {
          await view.query.fetch().catch(() => undefined);
        });
        await settle();
        expect(view.current().detail).toContain("Couldn’t check completion");
        expect(view.host()?.textContent).toContain("private-branch");
        expect(view.host()?.textContent).toContain("Restricted document");
        expect(view.host()?.textContent).toContain(
          "Couldn’t load linked documents"
        );
        expect(
          view
            .host()
            ?.querySelector('[role="switch"]')
            ?.getAttribute("aria-disabled")
        ).toBe("true");
        expect(
          [...(view.host()?.querySelectorAll("button") ?? [])].filter(
            (button) => button.textContent?.startsWith("Retry")
          )
        ).toHaveLength(2);
        expect(view.host()?.textContent).not.toContain("Unlink");
        expect(view.host()?.textContent).not.toContain("Link document");
        await act(() =>
          view.host()?.querySelector<HTMLElement>('[role="switch"]')?.click()
        );
        expect(fetch).toHaveBeenCalledTimes(1);
        await view.fail(new ApiError("/detail", 404));
        expect(view.host()?.textContent).not.toContain("private-branch");
        expect(view.host()?.textContent).not.toContain("Restricted document");
        expect(view.host()?.querySelector('[role="switch"]')).toBeNull();
      } finally {
        fetch.mockRestore();
        await view.dispose();
      }
    }));

  test("a failed completion write offers Retry rather than Complete todo now", () =>
    withDom(async () => {
      const view = await harness();
      const respond = Object.assign(
        (
          _path: Parameters<typeof globalThis.fetch>[0],
          init?: Parameters<typeof globalThis.fetch>[1]
        ) =>
          Promise.resolve(
            init?.method === "PUT"
              ? Response.json({}, { status: 500 })
              : Response.json(detail)
          ),
        { preconnect: globalThis.fetch.preconnect }
      );
      const fetch = spyOn(globalThis, "fetch").mockImplementation(respond);
      try {
        await act(() => view.current().action?.run());
        await settle();
        expect(view.current().label).toBe("Retry");
        expect(view.current().detail).toContain("Couldn’t update completion");
        expect(view.current().action?.disabled).toBe(false);
      } finally {
        fetch.mockRestore();
        await view.dispose();
      }
    }));

  for (const target of ["completion", "development"] as const) {
    for (const status of [403, 429]) {
      for (const writeStatus of [200, 500]) {
        test(`late ${target} ${writeStatus} response preserves read ${status} without refetch`, () =>
          withDom(async () => {
            const view = await harness(true);
            let finish: (response: Response) => void = () => {
              throw new Error("Mutation request did not start.");
            };
            const response = new Promise<Response>((resolve) => {
              finish = resolve;
            });
            const fetch = spyOn(globalThis, "fetch").mockReturnValue(response);
            const invalidate = spyOn(view.client, "invalidateQueries");
            const operation = {
              id: WorkCompletionRequestId.make(
                "80af68c5-3a5e-4571-8805-6604ba754e41"
              ),
              state: "queued",
              origin: "manual",
              version: 1,
              desired: true,
              pullNumber: null,
              changed: false,
              inspecting: false,
            };
            try {
              await act(() => {
                if (target === "completion") {
                  view.current().action?.run();
                } else {
                  [...(view.host()?.querySelectorAll("button") ?? [])]
                    .find((button) => button.textContent === "Unlink")
                    ?.click();
                }
              });
              await settle();
              expect(fetch).toHaveBeenCalledTimes(1);
              const error = new ApiError("/detail", status, {
                retryAfterSeconds: 60,
              });
              await view.fail(error);
              await act(async () => {
                finish(Response.json(operation, { status: writeStatus }));
                await response;
              });
              await settle();
              expect(view.query.state.status).toBe("error");
              expect(view.query.state.error).toBe(error);
              expect(view.query.state.data).toBe(detail);
              expect(fetch).toHaveBeenCalledTimes(1);
              expect(invalidate).not.toHaveBeenCalled();
              expect(view.current().toggle).toBeUndefined();
              if (status === 403) {
                expect(view.current().completed).toBeUndefined();
                expect(view.host()?.textContent).not.toContain(
                  "private-branch"
                );
                expect(view.host()?.textContent).not.toContain(
                  "Restricted document"
                );
              } else {
                expect(view.current().action?.disabled).toBe(true);
                expect(view.host()?.textContent).toContain("private-branch");
              }
            } finally {
              finish(Response.json(operation));
              fetch.mockRestore();
              invalidate.mockRestore();
              await view.dispose();
            }
          }));
      }
    }
  }

  for (const failedRead of ["detail", "source"] as const) {
    for (const status of [403, 429]) {
      for (const writeStatus of [200, 500]) {
        test(`late merge rule ${writeStatus} preserves ${failedRead} ${status} independently`, () =>
          withDom(async () => {
            const view = await harness(true);
            let finish: (response: Response) => void = () => undefined;
            const response = new Promise<Response>((resolve) => {
              finish = resolve;
            });
            const fetch = spyOn(globalThis, "fetch").mockReturnValue(response);
            const invalidate = spyOn(view.client, "invalidateQueries");
            try {
              await act(() =>
                view.current().merge.mutate({ id: work.id, enabled: true })
              );
              await settle();
              expect(fetch).toHaveBeenCalledTimes(1);
              const failed = view.client.getQueryCache().find({
                queryKey:
                  failedRead === "detail" ? options.queryKey : sourceKey,
              });
              if (!failed) {
                throw new Error("Expected the failing read.");
              }
              const error = new ApiError("/read", status, {
                retryAfterSeconds: 60,
              });
              await act(() =>
                failed.setState({
                  status: "error",
                  error,
                  errorUpdatedAt: Date.now(),
                })
              );
              await settle();
              await act(async () => {
                finish(
                  Response.json(
                    { enabled: true, revision: 1 },
                    { status: writeStatus }
                  )
                );
                await response;
              });
              await settle();
              expect(failed.state.status).toBe("error");
              expect(failed.state.error).toBe(error);
              expect(failed.state.data).toBe(
                failedRead === "detail" ? detail : source
              );
              expect(fetch).toHaveBeenCalledTimes(1);
              expect(invalidate).not.toHaveBeenCalled();
              if (failedRead === "detail" && status === 403) {
                expect(view.host()?.textContent).not.toContain(
                  "private-branch"
                );
                expect(view.current().completed).toBeUndefined();
              }
              if (writeStatus === 200) {
                const healthy = view.client.getQueryState(
                  failedRead === "detail" ? sourceKey : options.queryKey
                );
                expect(healthy?.status).toBe("success");
              }
              await act(() =>
                view.current().merge.mutate({ id: work.id, enabled: false })
              );
              await settle();
              expect(fetch).toHaveBeenCalledTimes(1);
            } finally {
              finish(Response.json({ enabled: true, revision: 1 }));
              fetch.mockRestore();
              invalidate.mockRestore();
              await view.dispose();
            }
          }));
      }
    }
  }

  test("stops polling on error, then restores pending and normal polling after success", () =>
    withDom(async () => {
      const wasServer = environmentManager.isServer();
      environmentManager.setIsServer(() => false);
      const intervals = spyOn(globalThis, "setInterval");
      const clears = spyOn(globalThis, "clearInterval");
      const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
        Response.json(detail)
      );
      const view = await harness();
      try {
        expect(intervals.mock.calls.some((call) => call[1] === 15_000)).toBe(
          true
        );
        const pending = {
          ...detail,
          completion: {
            ...detail.completion,
            operation: {
              id: WorkCompletionRequestId.make(
                "80af68c5-3a5e-4571-8805-6604ba754e41"
              ),
              state: "queued" as const,
              origin: "manual" as const,
              version: 1,
              desired: true,
              pullNumber: null,
              changed: false,
              inspecting: false,
            },
          },
        };
        await act(() => view.client.setQueryData(options.queryKey, pending));
        await settle();
        expect(intervals.mock.calls.at(-1)?.[1]).toBe(1500);
        const pendingTimer = intervals.mock.results.at(-1)?.value;
        const pollCount = () =>
          intervals.mock.calls.filter(
            (call) => call[1] === 1500 || call[1] === 15_000
          ).length;
        const before = pollCount();
        await view.fail(new Error("Provider unavailable"));
        expect(clears.mock.calls.some((call) => call[0] === pendingTimer)).toBe(
          true
        );
        expect(pollCount()).toBe(before);
        await act(() => Bun.sleep(1100));
        await act(async () => {
          await view.current().action?.run();
        });
        await settle();
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(intervals.mock.calls.at(-1)?.[1]).toBe(15_000);
        expect(view.current().toggle).toBeDefined();
        await act(() => view.client.setQueryData(options.queryKey, pending));
        await settle();
        expect(intervals.mock.calls.at(-1)?.[1]).toBe(1500);
      } finally {
        await view.dispose();
        fetch.mockRestore();
        intervals.mockRestore();
        clears.mockRestore();
        environmentManager.setIsServer(() => wasServer);
      }
    }));
});
