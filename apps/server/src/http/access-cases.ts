import type { NotPermitted, NotVisible } from "@avazal/access/domain/errors";
import { forbidden, notFound } from "./api-errors";

export type AccessDenied = NotVisible | NotPermitted;

export const accessCases = {
  NotVisible: notFound,
  NotPermitted: forbidden,
} as const satisfies Record<AccessDenied["_tag"], () => unknown>;
