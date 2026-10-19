import { COMPOSE } from "./cases/compose";
import { ELSEWHERE } from "./cases/elsewhere";
import { NEEDS_REPLY } from "./cases/needs-reply";
import { UPDATES } from "./cases/updates";
import { WAITING } from "./cases/waiting";
import type { SeedCases } from "./seed-case";

export const SEED_CASES: SeedCases = {
  threads: [...NEEDS_REPLY, ...WAITING, ...UPDATES, ...ELSEWHERE],
  compose: COMPOSE,
  senderOverrides: [
    { email: "feedback@slack.com", action: { _tag: "Move", tab: "other" } },
  ],
};
