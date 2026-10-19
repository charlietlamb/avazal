import { useState } from "react";
import { connectGmail } from "@/lib/auth-client";

const CONNECT_FAILED = "Gmail could not be connected. Try again.";

export function useConnectGmail() {
  const [error, setError] = useState<string | null>(null);
  const connect = async () => {
    setError(null);
    const result = await connectGmail().catch(() => null);
    if (!result || result.error) {
      setError(CONNECT_FAILED);
    }
  };
  return { connect, error };
}
