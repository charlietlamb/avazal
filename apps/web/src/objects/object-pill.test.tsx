import { expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { ObjectPill } from "@/objects/object-pill";
import { refQuery } from "@/objects/ref-queries";
import { CardedLinks } from "@/viewables/viewable-card";

const url = "https://acme.slack.com/docs/T0ACME/F0MEMO";
const ref: ObjectRef = {
  _tag: "RemoteFile",
  provider: "slack",
  fileId: "F0MEMO",
};
const memo: ObjectSummary = {
  _tag: "File",
  url,
  title: "Pricing memo",
  workspaceId: ChatWorkspaceId.make("chws_acme"),
  conversationId: ConversationId.make("chcv_general"),
  fileId: ExternalId.make("F0MEMO"),
  kind: "canvas",
  messageId: null,
};

const carded = (text: string | null) => {
  const client = new QueryClient();
  client.setQueryData(refQuery(url, ref).queryKey, memo);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <CardedLinks>
        <ObjectPill fallbackIcon={null} objectRef={ref} text={text} url={url} />
      </CardedLinks>
    </QueryClientProvider>
  );
};

test("a carded canvas mention reads as its name in plain text", () => {
  expect(carded(null)).toBe("Pricing memo");
});

test("a carded pasted link reads as the canvas name, not the url", () => {
  expect(carded(url)).toBe("Pricing memo");
});

test("a carded link keeps the label its author wrote", () => {
  expect(carded("the memo")).toBe("the memo");
});
