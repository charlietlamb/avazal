import { COMPOSE } from "./cases/compose";
import { DELIVERABILITY } from "./cases/deliverability";
import { ELSEWHERE } from "./cases/elsewhere";
import { NEEDS_REPLY } from "./cases/needs-reply";
import { RENDERING_CLIENTS } from "./cases/rendering-clients";
import { RENDERING_NEWSLETTERS } from "./cases/rendering-newsletters";
import { RENDERING_PERSONAL } from "./cases/rendering-personal";
import { UPDATES } from "./cases/updates";
import { WAITING } from "./cases/waiting";
import type { SeedCases } from "./seed-case";

export const SEED_CASES: SeedCases = {
  threads: [
    ...NEEDS_REPLY,
    ...WAITING,
    ...DELIVERABILITY,
    ...UPDATES,
    ...ELSEWHERE,
    ...RENDERING_NEWSLETTERS,
    ...RENDERING_PERSONAL,
    ...RENDERING_CLIENTS,
  ],
  compose: COMPOSE,
  senderOverrides: [
    { email: "feedback@slack.com", action: { _tag: "Move", tab: "other" } },
  ],
};
