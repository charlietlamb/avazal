import { companyFolder } from "./files/company";
import { customersFolder } from "./files/customers";
import { engineeringFolder } from "./files/engineering";
import { meetingsFolder } from "./files/meetings";
import { productFolder } from "./files/product";
import type { DemoFolder } from "./files/types";

export type { DemoFile, DemoFolder } from "./files/types";

export const FOLDERS: readonly DemoFolder[] = [
  productFolder,
  customersFolder,
  companyFolder,
  meetingsFolder,
  engineeringFolder,
];
