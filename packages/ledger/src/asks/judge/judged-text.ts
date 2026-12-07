import type { CueEvent } from "../cues/addressees";

interface EmailData {
  readonly actorName?: string;
  readonly cc?: readonly string[];
  readonly from?: string;
  readonly important?: boolean;
  readonly to?: readonly string[];
}

const sender = ({ actorName, from }: EmailData) =>
  actorName ? `${actorName} <${from}>` : (from ?? "");

const emailText = (event: CueEvent) => {
  const data = event.data as EmailData;
  return [
    `Subject: ${event.title ?? ""}`,
    `From: ${sender(data)}`,
    `To: ${(data.to ?? []).join(", ")}`,
    ...(data.cc?.length ? [`Cc: ${data.cc.join(", ")}`] : []),
    `Gmail marked it important: ${data.important ? "yes" : "no"}`,
    "",
    event.text ?? "",
  ].join("\n");
};

export const judgedText = (event: CueEvent) =>
  event.type.startsWith("gmail.") ? emailText(event) : (event.text ?? "");
