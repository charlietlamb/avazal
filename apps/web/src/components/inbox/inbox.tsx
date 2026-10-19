import { Inbox as InboxSchema } from "@avazal/schema/mail";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { useEffect, useState } from "react";
import { connectGmail } from "@/lib/auth-client";
import { InboxView } from "./inbox-view";

const INBOX_KEY = ["mail", "inbox"] as const;
const CLOCK_TICK_MS = 60_000;
const decodeInbox = Schema.decodeUnknownSync(InboxSchema);

const fetchInbox = async () => {
  const response = await fetch("/v1/mail/threads?limit=500");
  if (!response.ok) {
    throw new Error(`inbox ${response.status}`);
  }
  return decodeInbox(await response.json());
};

export function Inbox() {
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useQuery({
    queryKey: INBOX_KEY,
    queryFn: fetchInbox,
  });
  const [now, setNow] = useState(() => new Date());
  const [connectError, setConnectError] = useState<string>();

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    const events = new EventSource("/v1/mail/events");
    events.onmessage = () => {
      setNow(new Date());
      queryClient.invalidateQueries({ queryKey: INBOX_KEY });
    };
    events.onopen = () =>
      queryClient.invalidateQueries({ queryKey: INBOX_KEY });
    return () => {
      clearInterval(tick);
      events.close();
    };
  }, [queryClient]);

  const connect = async () => {
    setConnectError(undefined);
    const { error } = await connectGmail();
    if (error) {
      setConnectError("Gmail could not be connected. Try again.");
    }
  };

  if (isPending) {
    return <p className="text-muted-foreground text-sm">Loading your inbox…</p>;
  }
  if (isError) {
    return (
      <p className="text-muted-foreground text-sm">
        Your inbox could not be loaded. Refresh to try again.
      </p>
    );
  }
  return (
    <>
      {connectError ? (
        <p className="mb-4 text-destructive text-sm" role="alert">
          {connectError}
        </p>
      ) : null}
      <InboxView inbox={data} now={now} onConnect={connect} />
    </>
  );
}
