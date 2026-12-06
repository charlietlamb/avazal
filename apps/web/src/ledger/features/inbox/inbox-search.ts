import { Schema } from "effect";
import { type SearchOf, searchParams } from "@/ledger/lib/search-params";

const fields = { open: Schema.String };

export const validateInboxSearch = searchParams(fields);

export type InboxSearch = SearchOf<typeof fields>;
