import { cursorColumns } from "../columns";
import { ledger } from "../ledger-schema";

export const linkMarks = ledger.table("link_marks", cursorColumns());
