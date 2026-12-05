import { afterAll, describe, expect, mock, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, Suspense } from "react";
import { createRoot } from "react-dom/client";
import type { AccountPort } from "@/ledger/api/contract/account";
import type { WorkspaceView } from "@/ledger/api/contract/workspace";
import { AUTOSAVE_DEBOUNCE_MS } from "@/ledger/features/settings/save/autosave-listeners";

const { restore, window } = installDom();

afterAll(restore);

const WORKSPACE: WorkspaceView = {
  id: "ws_avazal",
  join: { canManage: true, domain: "avazal.com", enabled: false },
  logo: null,
  name: "Avazal",
};

const settle = () => act(() => Bun.sleep(AUTOSAVE_DEBOUNCE_MS + 100));

const renderGeneralForm = async (account: Partial<AccountPort>) => {
  const { AccountContext } = await import("@/ledger/api/account-context");
  const { GeneralForm } = await import(
    "@/ledger/features/settings/general/general-form"
  );
  const { PanelToaster } = await import("@avazal/ui/components/toast/sonner");
  const { workspaceOptions } = await import(
    "@/ledger/queries/settings-queries"
  );
  const port = {
    joinDomain: () => Promise.resolve(WORKSPACE.join),
    ...account,
  } as AccountPort;
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
  });
  client.setQueryData(workspaceOptions(port).queryKey, WORKSPACE);
  const host = window.document.createElement("main");
  window.document.body.append(host);
  const root = createRoot(host as never);
  await act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <AccountContext value={port}>
          <Suspense>
            <GeneralForm />
          </Suspense>
        </AccountContext>
        <PanelToaster />
      </QueryClientProvider>
    )
  );
  const input = host.querySelector("input");
  if (!input) {
    throw new Error("Missing workspace name input");
  }
  Object.assign(input, {
    attachEvent: () => undefined,
    detachEvent: () => undefined,
  });
  const dispatch = (name: string) =>
    input.dispatchEvent(new window.Event(name, { bubbles: true }) as never);
  const type = (value: string) =>
    act(() => {
      dispatch("focusin");
      Reflect.set(window.HTMLInputElement.prototype, "value", value, input);
      dispatch("input");
      dispatch("keyup");
    });
  const blur = () => act(() => dispatch("focusout"));
  const unmount = async () => {
    await act(() => root.unmount());
    host.remove();
  };
  return { blur, host, input, type, unmount };
};

describe("GeneralForm autosave", () => {
  test("debounces the workspace name and toasts once it saves", async () => {
    const renameWorkspace = mock((_name: string) => Promise.resolve());
    const form = await renderGeneralForm({ renameWorkspace });

    await form.type("A");
    await form.type("Ac");
    await form.type("Acme");
    expect(renameWorkspace).not.toHaveBeenCalled();

    await settle();
    expect(renameWorkspace.mock.calls.map(([name]) => name)).toEqual(["Acme"]);
    expect(window.document.body.textContent).toContain("Workspace name saved");
    await form.unmount();
  });

  test("saves the workspace name once on blur without waiting", async () => {
    const renameWorkspace = mock((_name: string) => Promise.resolve());
    const form = await renderGeneralForm({ renameWorkspace });

    await form.type("Acme Engineering");
    await form.blur();
    expect(renameWorkspace.mock.calls.map(([name]) => name)).toEqual([
      "Acme Engineering",
    ]);

    await settle();
    expect(renameWorkspace).toHaveBeenCalledTimes(1);
    await form.unmount();
  });

  test("rolls the name back and toasts when the save fails", async () => {
    const renameWorkspace = mock((_name: string) =>
      Promise.reject(new Error("offline"))
    );
    const form = await renderGeneralForm({ renameWorkspace });

    await form.type("Broken");
    await settle();

    expect(renameWorkspace.mock.calls.map(([name]) => name)).toEqual([
      "Broken",
    ]);
    expect(window.document.body.textContent).toContain(
      "Couldn’t save workspace name"
    );
    expect(form.input.value).toBe("Avazal");
    await form.unmount();
  });

  test("saves the join toggle straight away", async () => {
    const setJoinByDomain = mock((_enabled: boolean) => Promise.resolve());
    const form = await renderGeneralForm({ setJoinByDomain });

    await act(() =>
      form.host
        .querySelector("[role=switch]")
        ?.dispatchEvent(new window.MouseEvent("click", { bubbles: true }))
    );
    await act(() => Bun.sleep(50));

    expect(setJoinByDomain.mock.calls.map(([enabled]) => enabled)).toEqual([
      true,
    ]);
    expect(window.document.body.textContent).toContain(
      "Domain joining turned on"
    );
    await form.unmount();
  });
});
