import { Schema } from "effect";
import { ArtifactItem, ArtifactKind } from "../agents/runs/artifacts";
import { describedId } from "../ids/prefixed-id";
import { UserId } from "../principal";
import { TaskSource } from "../tasks/tasks";
import { viewableRef } from "./viewable";

export const ViewableKey = Schema.String.pipe(
  Schema.filter((id) => viewableRef(id) !== null),
  Schema.brand("ViewableKey")
);
export type ViewableKey = typeof ViewableKey.Type;

export const ShareToken = Schema.String.pipe(
  Schema.pattern(/^[A-Za-z0-9_-]{32}$/),
  Schema.brand("ShareToken")
);
export type ShareToken = typeof ShareToken.Type;

export const ViewableLevel = Schema.Literal("private", "org", "public");
export type ViewableLevel = typeof ViewableLevel.Type;

export const CHAT_LEVELS: readonly ViewableLevel[] =
  ViewableLevel.literals.filter((level) => level !== "private");

export const ViewableShare = Schema.Struct({
  token: ShareToken,
  enabledBy: describedId(
    UserId,
    "The Avazal user who turned the public link on."
  ),
  enabledAt: Schema.Date,
});
export type ViewableShare = typeof ViewableShare.Type;

export const ViewableAccess = Schema.Struct({
  level: ViewableLevel,
  levels: Schema.Array(ViewableLevel),
  owner: Schema.NullOr(UserId),
  share: Schema.NullOr(ViewableShare),
});
export type ViewableAccess = typeof ViewableAccess.Type;

export const ViewableLevelChange = Schema.Struct({ level: ViewableLevel });

export const SharedField = Schema.Struct({
  name: Schema.String,
  value: Schema.String,
});
export type SharedField = typeof SharedField.Type;

export const SharedViewable = Schema.Union(
  Schema.TaggedStruct("Canvas", { title: Schema.String, html: Schema.String }),
  Schema.TaggedStruct("List", { title: Schema.String, source: TaskSource }),
  Schema.TaggedStruct("Todo", {
    title: Schema.String,
    done: Schema.Boolean,
    fields: Schema.Array(SharedField),
  }),
  Schema.TaggedStruct("Artifact", {
    title: Schema.String,
    kind: ArtifactKind,
    items: Schema.Array(ArtifactItem),
  })
);
export type SharedViewable = typeof SharedViewable.Type;

export const SharedDocument = Schema.Struct({
  workspace: Schema.String,
  author: Schema.NullOr(Schema.String),
  updatedAt: Schema.NullOr(Schema.Date),
  content: SharedViewable,
});
export type SharedDocument = typeof SharedDocument.Type;

export const sharedPagePath = (token: ShareToken) => `/share/${token}`;
