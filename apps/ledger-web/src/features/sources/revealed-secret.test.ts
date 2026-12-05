import { expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { revealSecret } from "@/features/sources/revealed-secret";
import { revealedSecretOptions } from "@/queries/source-queries";

test("a created or rotated secret is kept for the source until dismissed", async () => {
  const queryClient = new QueryClient();
  const { queryKey } = revealedSecretOptions("src_1");
  revealSecret(queryClient, { id: "src_1", secret: "whsec_new" });
  expect(queryClient.getQueryData(queryKey)).toBe("whsec_new");
  await queryClient.resetQueries({ queryKey });
  expect(queryClient.getQueryData(queryKey)).toBeUndefined();
});
