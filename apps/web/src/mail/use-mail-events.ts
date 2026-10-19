import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { refreshMail } from "@/mail/mail-queries";

export function useMailEvents() {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => {
      setNow(new Date());
      refreshMail(queryClient);
    };
    const events = new EventSource("/v1/mail/events");
    events.onmessage = refresh;
    events.onopen = refresh;
    return () => events.close();
  }, [queryClient]);

  return now;
}
