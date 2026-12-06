import { cursorColumns } from "../columns";
import { ledger } from "../ledger-schema";

export const askCursors = ledger.table("ask_cursors", cursorColumns());
