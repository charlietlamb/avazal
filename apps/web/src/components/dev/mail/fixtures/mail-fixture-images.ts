import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { FixtureState } from "@/components/dev/dev-states";
import { ATTACHMENT_MESSAGE_ID } from "@/components/dev/mail/fixtures/mail-fixtures-thread-states";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { attachmentImageQuery } from "@/mail/reader/attachment-image-query";

const HUES = [15, 45, 150, 185, 210, 350];

const photo = (hue: number) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="336" height="240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 32% 42%)"/><stop offset="1" stop-color="hsl(${hue + 30} 36% 22%)"/></linearGradient></defs><rect width="336" height="240" fill="url(#g)"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export function useFixtureAttachmentImages(state: FixtureState) {
  const queryClient = useQueryClient();
  useState(() => {
    if (state !== "thread-attachments") {
      return;
    }
    HUES.forEach((hue, index) => {
      seedQuery(
        queryClient,
        attachmentImageQuery(ATTACHMENT_MESSAGE_ID, index).queryKey,
        photo(hue),
        { staleTime: Number.POSITIVE_INFINITY }
      );
    });
  });
}
