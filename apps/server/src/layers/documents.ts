import { MembershipLive } from "@avazal/auth/membership/membership";
import { DocumentsLive } from "@avazal/documents/documents-live";
import { DocumentSyncLive } from "@avazal/documents/sync/document-sync-live";
import { DocumentWakeLive } from "@avazal/documents/sync/document-wake";
import { Layer } from "effect";
import { DocumentSourcesLive } from "../adapters/document-sources";

export const DocumentsFeatureLive = DocumentSyncLive.pipe(
  Layer.provideMerge(DocumentsLive),
  Layer.provideMerge(DocumentSourcesLive),
  Layer.provideMerge(MembershipLive),
  Layer.provideMerge(DocumentWakeLive)
);
