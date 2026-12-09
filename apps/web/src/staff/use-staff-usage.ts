import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { staffUsageOptions } from "@/staff/staff-queries";

export const useStaffUsage = () => {
  const { data } = useSuspenseQuery(staffUsageOptions());
  const [now] = useState(Date.now);
  if (data === "forbidden") {
    throw new Error("Staff only");
  }
  return { usage: data, now };
};
