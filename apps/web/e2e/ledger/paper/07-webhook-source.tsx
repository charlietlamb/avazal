export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip w-360 h-225 pr-2 py-2 bg-background antialiased text-xs/4">
      <div className="w-58 shrink-0 flex flex-col py-1 px-3">
        <div className="flex items-center h-10 px-2 gap-2.25 shrink-0">
          <div className="flex items-center justify-center shrink-0 rounded-sm bg-ink size-5">
            <div className="rounded-xs shrink-0 [box-shadow:var(--color-background)_0px_0px_0px_2px_inset] size-2" />
          </div>
          <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-sm/5">
            Autumn
          </div>
          <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
            <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="grow basis-[0%]" />
          <div className="flex items-center justify-center shrink-0 size-7">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <circle cx="7" cy="7" r="4.25" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M10.2 10.2 13.5 13.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
        </div>
        <div className="flex flex-col mt-2.5 gap-px">
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M1.5 8h3l2-5 3 10 2-5h3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Log
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Chains
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <circle cx="6" cy="5.5" r="2.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M1.8 13c.6-2.2 2.2-3.3 4.2-3.3s3.6 1.1 4.2 3.3M10.6 3.4a2.3 2.3 0 0 1 0 4.3M12 9.9c1.2.5 1.9 1.5 2.2 3.1" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              People
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M9 1.8 3.6 9h4.1l-.7 5.2L12.4 7H8.3L9 1.8Z" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Triggers
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M6 1.8v3M10 1.8v3M4 4.8h8v2.6a4 4 0 0 1-8 0V4.8ZM8 11.4v2.8" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
              Sources
            </div>
          </div>
        </div>
        <div className="flex items-center h-7 mt-5 px-2 shrink-0">
          <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
            Views
          </div>
        </div>
        <div className="flex flex-col gap-px">
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M3 4.5h10M5 8h6M7 11.5h2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
              Involving me
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M3 4.5h10M5 8h6M7 11.5h2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
              Deploys
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M3 4.5h10M5 8h6M7 11.5h2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
              Acme
            </div>
          </div>
        </div>
        <div className="grow basis-[0%]" />
        <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
          <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
            <circle cx="8" cy="8" r="2.2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
            <path d="M8 1.8v1.8M8 12.4v1.8M1.8 8h1.8M12.4 8h1.8M3.6 3.6l1.3 1.3M11.1 11.1l1.3 1.3M3.6 12.4l1.3-1.3M11.1 4.9l1.3-1.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
            Settings
          </div>
        </div>
        <div className="flex items-center h-10 mt-0.5 px-2 gap-2.5 shrink-0">
          <div className="flex items-center justify-center rounded-sm shrink-0 bg-avatar-teal size-5">
            <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
              C
            </div>
          </div>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
            Charlie Lamb
          </div>
        </div>
      </div>
      <div className="flex flex-col min-w-0 grow basis-[0%] rounded-panel overflow-clip [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-panel">
        <div className="flex items-center h-13 shrink-0 pr-4 pl-6 gap-2 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
          <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
            Sources
          </div>
          <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
            <path d="m6 4 4 4-4 4" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
            Support desk
          </div>
          <div className="grow basis-[0%]" />
          <div className="flex items-center justify-center shrink-0 size-7">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
              <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
              <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
            </svg>
          </div>
        </div>
        <div className="flex min-h-0 grow basis-[0%]">
          <div className="flex flex-col min-w-0 grow basis-[0%] pt-9 px-14">
            <div className="flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M6.5 3.5a2.5 2.5 0 1 1 3.9 2.1L8 9.6M3.6 8.6a2.5 2.5 0 1 0 2.2 4.4H10.5M12.4 13.2a2.5 2.5 0 1 0-1.7-4.6L8.3 4.7" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                Webhook
              </div>
            </div>
            <div className="tracking-[-0.02em] mt-2.5 font-['Inter',system-ui,sans-serif] font-[600] text-ink text-heading/7.5">
              Support desk
            </div>
            <div className="flex flex-col mt-7">
              <div className="flex items-center h-9 shrink-0">
                <div className="w-28 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  URL
                </div>
                <div className="flex items-center h-7.5 pr-1 pl-2.5 rounded-md gap-2 [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
                  <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink text-xs/4">
                    https://in.avazal.com/w/autumn/support-desk
                  </div>
                  <div className="flex items-center justify-center rounded-sm shrink-0 size-6">
                    <svg width="13" height="13" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <rect x="5.5" y="5.5" width="8" height="8" rx="1.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
                      <path d="M10.5 3.5v-.3A1.7 1.7 0 0 0 8.8 1.5H4.2a1.7 1.7 0 0 0-1.7 1.7v4.6c0 .94.76 1.7 1.7 1.7h.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
                    </svg>
                  </div>
                </div>
              </div>
              <div className="flex items-center h-9 shrink-0">
                <div className="w-28 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Signing secret
                </div>
                <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink text-xs/4">
                  whsec_••••••••••••3f9a
                </div>
                <div className="flex items-center h-7 ml-2 px-2.5 rounded-md">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                    Rotate
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center h-9 mt-6 gap-3 shrink-0">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                Fields
              </div>
            </div>
            <div className="flex flex-col pt-1">
              <div className="flex items-center h-8.5 shrink-0">
                <div className="w-28 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Person
                </div>
                <div className="flex items-center h-5.5 px-1.75 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                  <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink-body text-xs/4">
                    requester.email
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8.5 shrink-0">
                <div className="w-28 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Action
                </div>
                <div className="flex items-center h-5.5 px-1.75 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                  <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink-body text-xs/4">
                    event
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8.5 shrink-0">
                <div className="w-28 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Subject
                </div>
                <div className="flex items-center h-5.5 px-1.75 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                  <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink-body text-xs/4">
                    ticket.subject
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8.5 shrink-0">
                <div className="w-28 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Linked to
                </div>
                <div className="flex items-center h-5.5 px-1.75 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                  <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink-body text-xs/4">
                    ticket.linear_id
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8.5 shrink-0">
                <div className="w-28 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Time
                </div>
                <div className="flex items-center h-5.5 px-1.75 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                  <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink-body text-xs/4">
                    created_at
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center h-9 mt-6 gap-3 shrink-0">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                Deliveries
              </div>
            </div>
            <div className="flex items-center h-8.5 mt-1 gap-2 shrink-0">
              <div className="rounded-[3px] shrink-0 [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] size-1.5" />
              <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                Waiting for the first delivery
              </div>
              <div className="grow basis-[0%]" />
              <div className="flex items-center h-7 px-2.5 rounded-md [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Send test event
                </div>
              </div>
            </div>
            <div className="flex flex-col mt-2.5 py-3 px-3.5 rounded-md [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
              <div className="flex gap-4">
                <div className="flex flex-col shrink-0 text-right w-3">
                  <div className="text-right font-['Geist_Mono',system-ui,sans-serif] text-ink-subtle text-xs/5">
                    1
                  </div>
                  <div className="text-right font-['Geist_Mono',system-ui,sans-serif] text-ink-subtle text-xs/5">
                    2
                  </div>
                  <div className="text-right font-['Geist_Mono',system-ui,sans-serif] text-ink-subtle text-xs/5">
                    3
                  </div>
                </div>
                <div className="flex grow shrink basis-[0%] flex-col min-w-0">
                  <div className="whitespace-pre font-['Geist_Mono',system-ui,sans-serif] text-code-plain text-xs/5">
                    <span className="[color:var(--color-code-keyword)]">curl</span> -X POST https://in.avazal.com/w/autumn/support-desk \
                  </div>
                  <div className="whitespace-pre font-['Geist_Mono',system-ui,sans-serif] text-code-plain text-xs/5">
                    {'  '}-H <span className="text-code-string">"X-Avazal-Signature: $SIG"</span> \
                  </div>
                  <div className="whitespace-pre font-['Geist_Mono',system-ui,sans-serif] text-code-plain text-xs/5">
                    {'  '}-d <span className="text-code-string">'&#123;"event":"ticket.opened","requester":&#123;"email":"jo@acme.com"&#125;&#125;'</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="flex flex-col w-75 shrink-0 py-7 px-6 [box-shadow:var(--color-border-subtle)_0.5px_0px_0px_inset]">
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Status
                </div>
                <div className="flex items-center gap-1.75">
                  <div className="rounded-[3px] shrink-0 [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] size-1.5" />
                  <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                    Waiting
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Visibility
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  Workspace
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Owner
                </div>
                <div className="flex items-center gap-1.75">
                  <div className="flex items-center justify-center rounded-[5px] shrink-0 bg-avatar-teal size-4.5">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                      C
                    </div>
                  </div>
                  <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                    Charlie
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Created
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  Today at 11:02
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
