export interface Concept {
  readonly ask: string;
  readonly pr: string;
  readonly slug: string;
  readonly ticket: string;
}

export interface Qualifier {
  readonly pr: string;
  readonly ticket: string;
}

export const parseConcept = (line: string): Concept => {
  const [ticket = "", pr = "", ask = "", slug = ""] = line.split("|");
  return { ticket, pr, ask, slug };
};

export const parseQualifier = (line: string): Qualifier => {
  const [ticket = "", pr = ""] = line.split("|");
  return { ticket, pr };
};

export interface PhraseBook {
  readonly acks: readonly string[];
  readonly asks: readonly string[];
  readonly branchKey: readonly string[];
  readonly branchPlain: readonly string[];
  readonly captions: readonly string[];
  readonly closers: readonly string[];
  readonly concepts: readonly (readonly Concept[])[];
  readonly fileTitles: readonly string[];
  readonly followUps: readonly string[];
  readonly hedgeFrames: readonly string[];
  readonly hedgeKey: readonly string[];
  readonly hedgeUrl: readonly string[];
  readonly prBodyClosing: readonly string[];
  readonly prBodyPlain: readonly string[];
  readonly prBodyUrl: readonly string[];
  readonly prTitleKey: readonly string[];
  readonly qualifiers: readonly Qualifier[];
  readonly replyUrl: readonly string[];
  readonly rootKey: readonly string[];
  readonly rootPlain: readonly string[];
  readonly rootUrl: readonly string[];
  readonly rootVague: readonly string[];
  readonly sessionPlain: readonly string[];
  readonly sessionText: readonly string[];
  readonly sessionTitleKey: readonly string[];
  readonly thanks: readonly string[];
  readonly ticketBodies: readonly string[];
  readonly vagueAsks: readonly string[];
}
