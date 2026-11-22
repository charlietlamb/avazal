import { useEffect } from "react";
import {
  connectGoogle,
  reportErrors,
} from "@/components/desktop/handoff-client";
import { LandingFrame } from "@/components/landing/landing-frame";

let connecting = false;

export function DesktopConnect() {
  useEffect(() => {
    if (!connecting) {
      connecting = true;
      reportErrors(connectGoogle)();
    }
  }, []);
  return (
    <LandingFrame
      body="Taking you to Google to finish connecting your account."
      title="Connecting Google."
    />
  );
}
