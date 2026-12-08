import { Data } from "effect";

const MESSAGES = {
  NoSavedRevision: "This document has no saved revision.",
  CurrentRevisionNotLoaded: "Load the current document before restoring.",
  DraftNotSaved: "Save your edits before choosing a version.",
  NoRebaseTarget: "Nothing to rebase",
} as const;

type Reason = keyof typeof MESSAGES;

export class DocumentWriteBlocked extends Data.TaggedError(
  "DocumentWriteBlocked"
)<{
  readonly reason: Reason;
  readonly message: string;
}> {
  constructor(reason: Reason) {
    super({ reason, message: MESSAGES[reason] });
  }
}
