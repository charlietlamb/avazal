import { Schema } from "effect";
import { searchParams } from "@/ledger/lib/search-params";

export const validatePeopleSearch = searchParams({ q: Schema.String });
