import { Schema } from "effect";
import { searchParams } from "@/ledger/lib/search-params";

export const validateStaffSearch = searchParams({ q: Schema.String });
