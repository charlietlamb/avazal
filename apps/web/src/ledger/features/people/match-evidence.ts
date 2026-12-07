const EVIDENCE: Readonly<Record<string, string>> = {
  email: "Same email",
  photo: "Same profile photo",
  nearphoto: "Similar profile photo",
  fullname: "Same name",
  firstname: "Same first name",
  nameprefix: "Similar name",
  initials: "Matching initials",
};

const MATCH = "match-";

export const matchEvidence = (method: string | null | undefined) =>
  method?.startsWith(MATCH)
    ? method
        .slice(MATCH.length)
        .split("-")
        .flatMap((signal) => EVIDENCE[signal] ?? [])
    : [];
