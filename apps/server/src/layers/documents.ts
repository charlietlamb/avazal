import { MembershipLive } from "@avazal/auth/membership";
import { DocumentSyncLive } from "@avazal/documents/document-sync-live";
import { DocumentsLive } from "@avazal/documents/documents-live";
import { Layer } from "effect";
import { DocumentSourcesLive } from "../adapters/document-sources";

export const DocumentsFeatureLive = DocumentSyncLive.pipe(
  Layer.provideMerge(DocumentsLive),
  Layer.provideMerge(DocumentSourcesLive),
  Layer.provideMerge(MembershipLive)
);
