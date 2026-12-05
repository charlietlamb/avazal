import type { LinkModel } from "../model/link-model";
import { authorOf, roleOf } from "../model/roles";
import type { LinkEvent } from "./link-event";

const MAX_DEPTH = 4;

export interface TextField {
  readonly path: string;
  readonly value: string;
}

const leaves = (value: unknown, path: string, depth: number): TextField[] => {
  if (typeof value === "string") {
    return value.length > 0 ? [{ path, value }] : [];
  }
  if (typeof value !== "object" || value === null || depth >= MAX_DEPTH) {
    return [];
  }
  return Object.entries(value).flatMap(([key, entry]) =>
    leaves(entry, `${path}.${key}`, depth + 1)
  );
};

export const textFields = (model: LinkModel, event: LinkEvent) => {
  const role = roleOf(model, event.subject);
  return [
    { path: "title", value: event.title },
    ...(event.text ? [{ path: "text", value: event.text }] : []),
    ...leaves(event.data ?? {}, "data", 0),
  ].filter((field) => authorOf(role, field.path, false) !== "owner");
};
