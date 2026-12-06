import { afterAll, expect, mock, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
} from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { NewSource } from "@/ledger/api/contract/source";

const { restore, window } = installDom();

afterAll(async () => {
  await restore();
});

const created: NewSource[] = [];
let release: () => void = () => undefined;

mock.module("@/ledger/features/sources/use-create-source", () => ({
  useCreateSource: () =>
    useMutation({
      mutationFn: (source: NewSource) => {
        created.push(source);
        return new Promise<void>((resolve) => {
          release = resolve;
        });
      },
    }),
}));

test("a double click on a source creates it once", async () => {
  const { useConnectSource } = await import(
    "@/ledger/features/sources/use-connect-source"
  );
  let connect: (source: NewSource) => void = () => undefined;
  function Probe() {
    connect = useConnectSource().connect;
    return null;
  }
  const host = window.document.createElement("main");
  window.document.body.append(host);
  const root = createRoot(host as never);
  await act(() =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <Probe />
      </QueryClientProvider>
    )
  );
  const webhook = { kind: "webhook", name: "Webhook" } as const;
  await act(() => {
    connect(webhook);
    connect(webhook);
  });
  expect(created).toEqual([webhook]);
  await act(() => release());
  await act(() => root.unmount());
});
