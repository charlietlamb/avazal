import type { NotVisible } from "@avazal/access/domain/errors";
import type { NotPermitted } from "@avazal/schema/access/errors";
import { forbidden, notFound } from "./api-errors";

export type AccessDenied = NotVisible | NotPermitted;

export const accessCases = {
  NotVisible: notFound,
  NotPermitted: forbidden,
} as const satisfies Record<AccessDenied["_tag"], () => unknown>;
