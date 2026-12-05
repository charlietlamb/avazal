import { expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { revealSecret } from "@/ledger/features/sources/revealed-secret";
import { revealedSecretOptions } from "@/ledger/queries/source-queries";

const BROWSER_DEFAULT_GC_MS = 5 * 60_000;
const DEVICE_CACHE_MIN_GC_MS = 24 * 60 * 60_000;

test("a created or rotated secret is kept for the source until dismissed", async () => {
  const queryClient = new QueryClient();
  const { queryKey } = revealedSecretOptions("src_1");
  revealSecret(queryClient, { id: "src_1", secret: "whsec_new" });
  expect(queryClient.getQueryData(queryKey)).toBe("whsec_new");
  await queryClient.resetQueries({ queryKey });
  expect(queryClient.getQueryData(queryKey)).toBeUndefined();
});

test("a revealed secret is too short lived for the device cache to keep", () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: BROWSER_DEFAULT_GC_MS } },
  });
  const observer = new QueryObserver(
    queryClient,
    revealedSecretOptions("src_1")
  );
  const stop = observer.subscribe(() => undefined);
  revealSecret(queryClient, { id: "src_1", secret: "whsec_new" });
  expect(observer.getCurrentResult().data).toBe("whsec_new");
  expect(observer.getCurrentQuery().gcTime).toBeLessThan(
    DEVICE_CACHE_MIN_GC_MS
  );
  stop();
});
