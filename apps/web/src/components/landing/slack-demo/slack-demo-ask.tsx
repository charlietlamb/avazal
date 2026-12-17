import { ines } from "@/components/landing/demo/demo-people";
import { SlackDemoMessage } from "@/components/landing/slack-demo/slack-demo-message";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

export function SlackDemoAsk() {
  return (
    <SlackDemoMessage
      avatar={<PersonAvatar person={ines} size={32} />}
      name={ines.name}
      time="10:42"
    >
      <p>
        <span className="rounded-xs bg-alpha-8 px-1 font-medium text-ink">
          @Avazal
        </span>{" "}
        are we clear to launch custom domains?
      </p>
    </SlackDemoMessage>
  );
}
