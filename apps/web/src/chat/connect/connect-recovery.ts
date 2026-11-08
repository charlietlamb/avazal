import { rejectionOf } from "@/chat/surfaces/surface-errors";

export const connectRecovery = (error: unknown) => rejectionOf(error)?.recovery;
