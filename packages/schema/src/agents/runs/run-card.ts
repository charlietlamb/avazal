import type { HarnessId } from "@avazal/harnesses/schema/harness";
import type { RichText } from "../../chat/messages/rich-text";
import { HARNESS_INFO } from "./catalog";

export const runStarted = (harness: HarnessId, url: string): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: [
        {
          _tag: "Link",
          url,
          text: `${HARNESS_INFO[harness].name} thread started in Avazal`,
        },
      ],
    },
  ],
});
