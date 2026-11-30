import {
  isObjectId,
  type ObjectId,
  type ObjectPrefix,
  prefixOf,
} from "@avazal/schema/refs/object-id";

export type ObjectDestination =
  | { readonly _tag: "Home" }
  | {
      readonly _tag:
        | "Shared"
        | "Thread"
        | "Event"
        | "Document"
        | "Run"
        | "Issue"
        | "Conversation";
      readonly id: ObjectId;
    };

const DESTINATIONS: Readonly<
  Partial<Record<ObjectPrefix, Exclude<ObjectDestination["_tag"], "Home">>>
> = {
  lst: "Shared",
  tsk: "Shared",
  mthr: "Thread",
  cevt: "Event",
  doc: "Document",
  arun: "Run",
  lin: "Issue",
};

export const destinationOf = (id: string): ObjectDestination =>
  isObjectId(id)
    ? { _tag: DESTINATIONS[prefixOf(id)] ?? "Conversation", id }
    : { _tag: "Home" };
