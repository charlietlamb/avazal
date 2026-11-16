import type { RichText } from "../../chat/messages/rich-text";
import { HARNESS_INFO } from "./catalog";
import type { HarnessId } from "./harness";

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
