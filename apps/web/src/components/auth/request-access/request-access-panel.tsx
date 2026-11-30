import { useQuery } from "@tanstack/react-query";
import { DateTime } from "effect";
import { useState } from "react";
import { myAccessRequestQuery } from "@/components/auth/request-access/access-request-queries";
import { RequestAccessForm } from "@/components/auth/request-access/request-access-form";
import { RequestAccessStatus } from "@/components/auth/request-access/request-access-status";
import { requestStage } from "@/components/auth/request-access/request-stage";

export function RequestAccessPanel({
  description,
  email,
  source,
}: {
  readonly description?: string;
  readonly email: string;
  readonly source?: string;
}) {
  const query = useQuery(myAccessRequestQuery());
  const [editing, setEditing] = useState(false);
  if (query.isPending) {
    return (
      <div aria-hidden className="invisible flex w-full justify-center" inert>
        <RequestAccessForm
          description={description}
          email={email}
          onSent={() => undefined}
          source={source}
        />
      </div>
    );
  }
  const request = query.data ?? null;
  const stage = editing ? "form" : requestStage(request, DateTime.unsafeNow());
  if (stage === "form") {
    return (
      <RequestAccessForm
        description={description}
        email={editing ? "" : email}
        onSent={() => setEditing(false)}
        source={source}
      />
    );
  }
  return (
    <RequestAccessStatus
      email={request?.email ?? email}
      onEdit={() => setEditing(true)}
      stage={stage}
    />
  );
}
