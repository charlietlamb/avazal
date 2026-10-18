import { Inbox as InboxSchema } from "@avazal/schema/mail";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { useEffect, useState } from "react";
import { connectGmail } from "@/lib/auth-client";
import { InboxView } from "./inbox-view";

const INBOX_KEY = ["mail", "inbox"] as const;
const decodeInbox = Schema.decodeUnknownSync(InboxSchema);

const fetchInbox = async () => {
  const response = await fetch("/v1/mail/threads?limit=500");
  if (!response.ok) {
    throw new Error(`inbox ${response.status}`);
  }
  return decodeInbox(await response.json());
};

const EMPTY = { mailboxes: [], threads: [] };

export function Inbox() {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: INBOX_KEY, queryFn: fetchInbox });
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const events = new EventSource("/v1/mail/events");
    events.onmessage = () => {
      setNow(new Date());
      queryClient.invalidateQueries({ queryKey: INBOX_KEY });
    };
    events.onopen = () =>
      queryClient.invalidateQueries({ queryKey: INBOX_KEY });
    return () => events.close();
  }, [queryClient]);

  return <InboxView inbox={data ?? EMPTY} now={now} onConnect={connectGmail} />;
}
