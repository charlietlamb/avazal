import {
  DocumentId,
  DocumentRevisionId,
  type FileNode,
} from "@avazal/schema/documents";
export const PILOT_ID = DocumentId.make("doc_pilot");
const FOLDER_ID = DocumentId.make("doc_customers");
const NOW = "2026-10-28T22:00:00.000Z";
export const FILES_FIXTURE: readonly FileNode[] = [
  {
    id: FOLDER_ID,
    parentId: null,
    name: "Customers",
    kind: "folder",
    revisionId: null,
    version: 1,
    updatedAt: NOW,
  },
  {
    id: PILOT_ID,
    parentId: FOLDER_ID,
    name: "Northwind pilot plan",
    kind: "file",
    revisionId: DocumentRevisionId.make("drev_pilot"),
    version: 1,
    updatedAt: NOW,
  },
  {
    id: DocumentId.make("doc_harbor"),
    parentId: FOLDER_ID,
    name: "Harbor renewal notes",
    kind: "file",
    revisionId: DocumentRevisionId.make("drev_harbor"),
    version: 1,
    updatedAt: NOW,
  },
  {
    id: DocumentId.make("doc_engineering"),
    parentId: null,
    name: "Engineering",
    kind: "folder",
    revisionId: null,
    version: 1,
    updatedAt: NOW,
  },
  {
    id: DocumentId.make("doc_handbook"),
    parentId: null,
    name: "Handbook",
    kind: "folder",
    revisionId: null,
    version: 1,
    updatedAt: NOW,
  },
];
export const PILOT_MARKDOWN = `# Northwind pilot plan

## Goal

Get Northwind live on the pilot by mid-November with a six-month retention term and an option to extend, so legal can sign this week.

## Where things stand

- Legal is fine with everything except clause 7.2, per [Re: Pilot contract redlines](#redlines)
- Refund to be agreed before the renewal call in [#billing-approvals](#billing)

## Next steps

- [x] Send redlined contract to Northwind
- [ ] Agree retention wording for 7.2 with Ana
- [ ] Book onboarding for week of 10 Nov

## Reference material

[Pilot timeline.png](#timeline)
`;
