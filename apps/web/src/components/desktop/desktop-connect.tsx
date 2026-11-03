import { useEffect } from "react";
import { AuthFrame } from "@/components/auth/auth-frame";
import {
  connectGoogle,
  reportErrors,
} from "@/components/desktop/handoff-client";

let connecting = false;

export function DesktopConnect() {
  useEffect(() => {
    if (!connecting) {
      connecting = true;
      reportErrors(connectGoogle)();
    }
  }, []);
  return (
    <AuthFrame
      body="Taking you to Google to connect Gmail, Calendar and Contacts."
      title="Connecting Google"
    />
  );
}
