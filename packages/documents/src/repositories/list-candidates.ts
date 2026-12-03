import {
  documentBinding,
  documentDraft,
  documentRevision,
  fileNode,
} from "@avazal/db/schema";
import type { Member } from "@avazal/schema/principal";
import { and, eq, isNull, notExists, or } from "drizzle-orm";
import type { DocumentDatabase } from "../repository";
import { sourceSeenBy } from "./document-visibility";

export const listCandidates = (db: DocumentDatabase, member: Member) => {
  const emptyWithoutDraft = db
    .select({ id: documentRevision.id })
    .from(documentRevision)
    .leftJoin(
      documentDraft,
      and(
        eq(documentDraft.documentId, documentRevision.documentId),
        eq(documentDraft.organizationId, documentRevision.organizationId),
        eq(documentDraft.authorId, member.userId)
      )
    )
    .where(
      and(
        eq(documentRevision.id, fileNode.revisionId),
        eq(documentRevision.documentId, fileNode.id),
        eq(documentRevision.organizationId, fileNode.organizationId),
        eq(documentRevision.bytes, 0),
        isNull(documentDraft.documentId)
      )
    );

  return db
    .select({ node: fileNode, binding: documentBinding })
    .from(fileNode)
    .leftJoin(
      documentBinding,
      and(
        eq(documentBinding.documentId, fileNode.id),
        eq(documentBinding.organizationId, fileNode.organizationId)
      )
    )
    .where(
      and(
        eq(fileNode.organizationId, member.organizationId),
        isNull(fileNode.archivedAt),
        or(
          isNull(documentBinding.documentId),
          and(
            isNull(documentBinding.unavailableAt),
            sourceSeenBy(db, member),
            notExists(emptyWithoutDraft)
          )
        )
      )
    );
};
