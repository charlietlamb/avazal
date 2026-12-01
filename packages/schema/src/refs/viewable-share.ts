import { Schema } from "effect";
import { ArtifactItem, ArtifactKind } from "../agents/runs/artifacts";
import { describedId } from "../ids/prefixed-id";
import { UserId } from "../principal";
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

export const ViewableShare = Schema.Struct({
  token: ShareToken,
  enabledBy: describedId(
    UserId,
    "The Avazal user who turned the public link on."
  ),
  enabledAt: Schema.Date,
});
export type ViewableShare = typeof ViewableShare.Type;

export const SharedField = Schema.Struct({
  name: Schema.String,
  value: Schema.String,
});
export type SharedField = typeof SharedField.Type;

export const SharedViewable = Schema.Union(
  Schema.TaggedStruct("Canvas", { title: Schema.String, html: Schema.String }),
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

export const sharedPagePath = (token: ShareToken) => `/share/${token}`;
