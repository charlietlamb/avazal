import type { AuthInstance } from "@avazal/auth";

export const handleAuth = (request: Request, auth: AuthInstance) =>
  auth.handler(request);
