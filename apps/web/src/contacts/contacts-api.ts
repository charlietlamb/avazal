import {
  ContactDetail,
  type ContactId,
  type ContactPatch,
  ContactSummary,
} from "@avazal/schema/contacts";
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { jsonBody, request } from "@/mail/mail-api";

const CONTACTS_PATH = "/v1/contacts";
const CONTACTS_STALE_MS = 60_000;

export const CONTACTS_KEY = ["contacts"] as const;

const decodeList = Schema.decodeUnknownSync(Schema.Array(ContactSummary));
const decodeDetail = Schema.decodeUnknownSync(ContactDetail);

export const contactsListQuery = queryOptions({
  queryKey: [...CONTACTS_KEY, "list"],
  queryFn: async ({ signal }) =>
    decodeList(await (await request(CONTACTS_PATH, { signal })).json()),
  staleTime: CONTACTS_STALE_MS,
  meta: INLINE_ERRORS,
});

export const contactDetailQuery = (contactId: ContactId) =>
  queryOptions({
    queryKey: [...CONTACTS_KEY, "detail", contactId],
    queryFn: async ({ signal }) =>
      decodeDetail(
        await (
          await request(`${CONTACTS_PATH}/${contactId}`, { signal })
        ).json()
      ),
    staleTime: CONTACTS_STALE_MS,
    meta: INLINE_ERRORS,
  });

export function useUpdateContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      contactId,
      patch,
    }: {
      readonly contactId: ContactId;
      readonly patch: ContactPatch;
    }) => request(`${CONTACTS_PATH}/${contactId}`, jsonBody("PATCH", patch)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CONTACTS_KEY }),
  });
}
