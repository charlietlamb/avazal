import { Draft } from "@avazal/schema/mail/ai";

export const TIMES_TOKEN = "{{times}}";

export const withOfferedTimes = (draft: Draft, labels: readonly string[]) =>
  labels.length > 0 && draft.body.includes(TIMES_TOKEN)
    ? Draft.make({
        ...draft,
        body: draft.body.replaceAll(
          TIMES_TOKEN,
          labels.map((label) => `- ${label}`).join("\n")
        ),
      })
    : draft;
