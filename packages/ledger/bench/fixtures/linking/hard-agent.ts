import { sample } from "./hard-sample";
import type { Writer } from "./hard-writer";

export interface AgentSession {
  readonly at: number;
  readonly branch?: string;
  readonly harness: "capy" | "codex";
  readonly id: string;
  readonly index: number;
  readonly prUrl?: string;
  readonly text: string;
  readonly title: string;
}

export const sessionSubject = ({ harness, id }: AgentSession) =>
  `agent:${harness}-${id}`;

export const completeSession = (write: Writer, session: AgentSession) => {
  const inputTokens = 18_000 + sample(session.index, 71, 40_000);
  const outputTokens = 3000 + sample(session.index, 73, 9000);
  return write("session", "agent", session.at, {
    type: "agent.session.completed",
    subject: sessionSubject(session),
    title: session.title,
    text: session.text,
    data: {
      harness: session.harness,
      model: session.harness === "codex" ? "gpt-6.2" : "claude-opus-5-5",
      ...(session.branch ? { branch: session.branch } : {}),
      ...(session.prUrl ? { prUrl: session.prUrl } : {}),
      inputTokens,
      outputTokens,
      tokenCostUsd:
        Math.round((inputTokens * 0.000_002 + outputTokens * 0.000_01) * 100) /
        100,
    },
  });
};
