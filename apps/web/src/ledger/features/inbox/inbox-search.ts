import { Schema } from "effect";
import { searchParams } from "@/ledger/lib/search-params";

export const validateInboxSearch = searchParams({ open: Schema.String });
