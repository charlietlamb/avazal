const A = "A: a deployment of the merge commit never joins the chain";
const B = "B: the finish is read from the current board, so a reopen hides it";
const C = "C: a reply is judged before its thread's ask is written";
const D = "D: a cursor reset with the judge on rebuilds no asks";

export const blockedBy: Readonly<Record<string, string>> = {
  "tell: a deploy of the chain reads is live": A,
  "row 6: an unanswered ask whose chain finished, done": A,
  "row 12: a parked request whose chain shipped, Tell is live": A,
  "order: Decide, then Tell, then Reply newest first": A,
  "board: every Inbox board state from raw events": A,
  "row 10: told, then the chain reopened, Tell again": B,
  "resolve: a teammate's answer judged answers": C,
  "resolve: the asker withdraws, judged withdraws": C,
  "replay: rebuilding the projection keeps every ask id": D,
};
