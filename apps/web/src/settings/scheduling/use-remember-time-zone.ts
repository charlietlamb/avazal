import { useEffect } from "react";
import { rememberBrowserTimeZone } from "@/settings/api/scheduling-api";

export const useRememberTimeZone = (userId: string | undefined) => {
  useEffect(() => {
    if (userId) {
      rememberBrowserTimeZone();
    }
  }, [userId]);
};
