import { AccountDeletionStatus } from "@avazal/schema/account";
import { queryOptions } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const ACCOUNT = "/v1/account/deletion";
export const accountDeletionQuery = queryOptions({
  queryKey: ["settings", "account-deletion"],
  queryFn: ({ signal }) =>
    requestJson(AccountDeletionStatus, ACCOUNT, { signal }),
  meta: INLINE_ERRORS,
});
export const requestAccountDeletion = (confirmation: string) =>
  requestJson(
    AccountDeletionStatus,
    ACCOUNT,
    jsonBody("POST", { confirmation })
  );
export const cancelAccountDeletion = () =>
  requestJson(AccountDeletionStatus, ACCOUNT, { method: "DELETE" });
export const removeWorkspace = async (confirmation: string) => {
  await request("/v1/organization", jsonBody("DELETE", { confirmation }));
};
