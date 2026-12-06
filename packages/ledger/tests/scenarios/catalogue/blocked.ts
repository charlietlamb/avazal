const A = "A: a deployment of the merge commit never joins the chain";
const B = "B: the finish is read from the current board, so a reopen hides it";

export const blockedBy: Readonly<Record<string, string>> = {
  "tell: a deploy of the chain reads is live": A,
  "row 6: an unanswered ask whose chain finished, done": A,
  "row 12: a parked request whose chain shipped, Tell is live": A,
  "order: Decide, then Tell, then Reply newest first": A,
  "board: every Inbox board state from raw events": A,
  "row 10: told, then the chain reopened, Tell again": B,
};
