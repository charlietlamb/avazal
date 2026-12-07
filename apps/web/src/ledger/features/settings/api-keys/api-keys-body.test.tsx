import { afterAll, describe, expect, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { ApiKey, ConnectedApp } from "@/ledger/api/contract/access";

const { restore, window } = installDom();

afterAll(restore);

const KEY = {
  id: "key_1",
  name: "Deploy bot",
  prefix: "avl_deploy01",
  scopes: ["ledger:read"],
  createdAt: "2026-12-01T00:00:00.000Z",
} as ApiKey;

const APP = {
  clientId: "avl_ci_claude",
  name: "Claude Code",
  scopes: ["ledger:read", "offline_access"],
  connectedAt: "2026-12-02T00:00:00.000Z",
} as ConnectedApp;

const render = async (
  keys: readonly ApiKey[],
  apps: readonly ConnectedApp[]
) => {
  const { ApiKeysBody } = await import(
    "@/ledger/features/settings/api-keys/api-keys-body"
  );
  const host = window.document.createElement("main");
  window.document.body.append(host);
  const root = createRoot(host as never);
  await act(() =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <ApiKeysBody apps={apps} keys={keys} onCreate={() => undefined} />
      </QueryClientProvider>
    )
  );
  const headings = [...host.querySelectorAll("h2")].map(
    (heading) => heading.textContent
  );
  return {
    headings,
    search: host.querySelector("input[type=search]"),
    text: host.textContent ?? "",
    unmount: () => act(() => root.unmount()),
  };
};

describe("ApiKeysBody", () => {
  test("with nothing yet, shows one line and Create key without search", async () => {
    const view = await render([], []);
    expect(view.text).toContain("No keys yet");
    expect(view.text).toContain("Create key");
    expect(view.text).not.toContain("No connected apps");
    expect(view.search).toBeNull();
    expect(view.headings).toEqual(["Endpoints"]);
    await view.unmount();
  });

  test("lists keys and connected apps with search", async () => {
    const view = await render([KEY], [APP]);
    expect(view.text).toContain("Deploy bot");
    expect(view.text).toContain("Claude Code");
    expect(view.text).not.toContain("No keys yet");
    expect(view.search).not.toBeNull();
    expect(view.headings).toEqual(["Keys", "Connected apps", "Endpoints"]);
    await view.unmount();
  });

  test("shows connected apps without a Keys section when only apps exist", async () => {
    const view = await render([], [APP]);
    expect(view.text).toContain("No keys yet");
    expect(view.search).toBeNull();
    expect(view.headings).toEqual(["Connected apps", "Endpoints"]);
    await view.unmount();
  });
});
