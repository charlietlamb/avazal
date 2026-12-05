import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { Badge } from "@avazal/ui/components/badge/badge";
import { Notice } from "@avazal/ui/components/notice/notice";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import type { ReactNode } from "react";

const SIGN_UP_LINK = buttonVariants({ variant: "line", size: "mail" });

export function DemoGate({ children }: { readonly children: ReactNode }) {
  return (
    <>
      {children}
      <Notice
        className="fixed inset-x-3 bottom-3 z-50 md:right-auto md:bottom-4 md:left-1/2 md:-translate-x-1/2"
        role="status"
        variant="bar"
      >
        <Notice.Text className="flex items-center gap-2">
          <Badge variant="status">Demo</Badge>
          Avazal on sample data
        </Notice.Text>
        <a className={SIGN_UP_LINK} href={SITE_ORIGIN}>
          Sign up
        </a>
      </Notice>
    </>
  );
}
