import { rejectionOf } from "@/chat/surface-errors";

export const connectRecovery = (error: unknown) => rejectionOf(error)?.recovery;
