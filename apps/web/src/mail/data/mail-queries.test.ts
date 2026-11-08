import { describe, expect, it } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { refreshMail, SEND_CHECK_KEY } from "@/mail/data/mail-queries";

describe("refreshMail", () => {
  it("rechecks open send checks, so a slot booked elsewhere shows before send", async () => {
    const queryClient = new QueryClient();
    const key = [...SEND_CHECK_KEY, "reply"];
    queryClient.setQueryData(key, { blocks: [], warnings: [] });

    await refreshMail(queryClient);

    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  });
});
