import type { HarnessId } from "@avazal/harnesses/schema/harness";
import { Option } from "effect";
import { HARNESS_IDS, HARNESS_INFO } from "./catalog";

export interface LinkedSession {
  readonly harness: HarnessId;
  readonly sessionId: string;
}

const URLS = /https:\/\/[^\s<>()[\]"'`]+/g;

export const sessionIdIn = (harness: HarnessId, url: string) =>
  Option.fromNullable(
    HARNESS_INFO[harness].slackApp?.sessionLink.exec(url)?.[1]
  );

export const linkedSessionsIn = (text: string): readonly LinkedSession[] =>
  (text.match(URLS) ?? []).flatMap((url) =>
    HARNESS_IDS.flatMap((harness) =>
      Option.toArray(
        Option.map(sessionIdIn(harness, url), (sessionId) => ({
          harness,
          sessionId,
        }))
      )
    )
  );
