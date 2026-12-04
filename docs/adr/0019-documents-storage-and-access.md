# 0019. Documents storage and access

Status: Accepted

## Context

Documents upload revision bodies before the database write commits, and connected documents are visible only to viewers the live provider allows. Writes can lose races, and the provider check is expensive.

## Decisions

### Refused writes discard their uploaded body

A write refused with a typed outcome never committed, so nothing will reference the body prepare just uploaded; `discardIfRefused` removes it. Applies to `packages/documents/src/document-content.ts` (`discardIfRefused`).

### A sweep removes bodies no revision references

`revisionSweep` removes revision bodies uploaded before `before` that no revision row references: writes that lost a race after prepare uploaded the body. Applies to `packages/documents/src/sync/revision-sweep.ts` (`revisionSweep`).

### Visibility has one rule for every reader

One rule for every reader of a connected document, Documents and object refs alike: the live provider check behind `DocumentSourceAccess`, skipped while sync has the source marked unavailable. Applies to `packages/documents/src/sources/source-visibility.ts` (`sourceVisibility`).

### The SQL filter is a cheap necessary condition

`sourceSeenBy` is a cheap necessary condition for `DocumentSourceAccess`: resolving the viewer's Slack identity needs their chat account in that workspace. Applies to `packages/documents/src/repositories/document-visibility.ts` (`sourceSeenBy`).

### A malformed workspace id loses the id, not the document

A binding with a malformed workspace id loses the id, not the document, so `SourceWorkspaceId` decodes leniently to absent. Applies to `packages/schema/src/documents/documents.ts` (`SourceWorkspaceId`).
