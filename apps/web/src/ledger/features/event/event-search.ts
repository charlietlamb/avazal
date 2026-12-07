import { Schema } from "effect";
import { searchParams } from "@/ledger/lib/search-params";

export const validateEventSearch = searchParams({ open: Schema.String });
