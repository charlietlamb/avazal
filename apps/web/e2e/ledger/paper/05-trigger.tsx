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
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M9 1.8 3.6 9h4.1l-.7 5.2L12.4 7H8.3L9 1.8Z" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
              Triggers
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M6 1.8v3M10 1.8v3M4 4.8h8v2.6a4 4 0 0 1-8 0V4.8ZM8 11.4v2.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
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
            Triggers
          </div>
          <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
            <path d="m6 4 4 4-4 4" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
            Nudge slow reviews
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
            <div className="tracking-[-0.02em] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-heading/7.5">
              Nudge slow reviews
            </div>
            <div className="flex flex-col mt-5 rounded-lg [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
              <div className="pt-3.5 pb-4.5 px-3.5">
                <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-sm/5.25">
                  If a review request sits for a working day with no review, DM the reviewer in Slack with a one-line summary of the PR and a link. Skip drafts and anything that already has an approval.
                </div>
              </div>
              <div className="flex items-center pr-2 pl-2.5 gap-1.5 py-2">
                <div className="flex items-center h-6.5 px-2 rounded-[7px] gap-1.5 [background-color:var(--color-chip)]">
                  <svg width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                  </svg>
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-xs/4">
                    Review requested
                  </div>
                  <svg width="11" height="11" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="flex items-center h-6.5 px-2 rounded-[7px] gap-1.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                    Opus 5.5
                  </div>
                  <svg width="11" height="11" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="grow basis-[0%]" />
                <div className="flex items-center h-7 px-3 rounded-md bg-ink">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-background text-label/4.5">
                    Save
                  </div>
                </div>
              </div>
            </div>
            <div className="flex flex-col pt-7 -mx-2">
              <div className="flex items-center h-9 px-2 gap-3 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Today
                </div>
              </div>
              <div className="flex flex-col rounded-md [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
                <div className="flex items-center h-8.5 px-2 shrink-0">
                  <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] text-ink-muted text-xs/4">
                    10:20
                  </div>
                  <div className="items-center flex shrink-0 w-7">
                    <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <circle cx="8" cy="8" r="6.2" fill="none" stroke="var(--color-destructive)" strokeWidth="1.4" />
                      <path d="M8 4.9v3.5" fill="#000000" stroke="var(--color-destructive)" strokeWidth="1.5" strokeLinecap="round" />
                      <circle cx="8" cy="10.9" r="0.85" fill="var(--color-destructive)" />
                    </svg>
                  </div>
                  <div className="items-center flex grow shrink basis-[0%] min-w-0 gap-1.5">
                    <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-cobalt size-4.5">
                      <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                        P
                      </div>
                    </div>
                    <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                      Priya
                    </div>
                    <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-destructive text-label/4.5">
                      couldn't be nudged about
                    </div>
                    <div className="items-center flex h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                      <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                        #1187 Backfill Slack history
                      </div>
                    </div>
                  </div>
                  <div className="w-30 shrink-0 flex items-center justify-end gap-1.5">
                    <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                      ENG-418
                    </div>
                  </div>
                </div>
                <div className="flex flex-col pt-0.5 pr-2 pb-3.5 pl-22">
                  <div className="flex items-center h-7 shrink-0">
                    <div className="w-21 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                      Reason
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                      Slack disconnected for Autumn
                    </div>
                  </div>
                  <div className="flex items-center h-7 shrink-0">
                    <div className="w-21 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                      Waiting
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                      Since Wed at 09:58
                    </div>
                  </div>
                  <div className="flex items-center mt-2.5 gap-1.5">
                    <div className="flex items-center h-7 px-2.5 rounded-md [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                      <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                        Reconnect Slack
                      </div>
                    </div>
                    <div className="flex items-center h-7 px-2.5 rounded-md">
                      <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                        Retry
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center h-9 mt-2 px-2 gap-3 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Yesterday
                </div>
              </div>
              <div className="flex items-center h-8.5 px-2 shrink-0">
                <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  16:02
                </div>
                <div className="w-7 shrink-0 flex items-center">
                  <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M9 1.8 3.6 9h4.1l-.7 5.2L12.4 7H8.3L9 1.8Z" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="items-center flex grow shrink basis-[0%] min-w-0 gap-1.5">
                  <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-gold size-4.5">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                      D
                    </div>
                  </div>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                    Dan
                  </div>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    was nudged about
                  </div>
                  <div className="items-center flex h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                    <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                      #1183 Person merge rules
                    </div>
                  </div>
                </div>
                <div className="w-30 shrink-0 flex items-center justify-end gap-1.5">
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                    ENG-405
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8.5 px-2 shrink-0">
                <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  11:30
                </div>
                <div className="w-7 shrink-0 flex items-center">
                  <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M9 1.8 3.6 9h4.1l-.7 5.2L12.4 7H8.3L9 1.8Z" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="items-center flex grow shrink basis-[0%] min-w-0 gap-1.5">
                  <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-teal size-4.5">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                      C
                    </div>
                  </div>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                    Charlie
                  </div>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    was nudged about
                  </div>
                  <div className="items-center flex h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                    <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                      #1179 Neutral focus ring
                    </div>
                  </div>
                </div>
                <div className="w-30 shrink-0 flex items-center justify-end gap-1.5">
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                    ENG-401
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="flex flex-col w-75 shrink-0 pt-9 px-6">
            <div className="flex flex-col">
              <div className="h-7 content-center shrink-0 font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
                Properties
              </div>
              <div className="flex items-center h-8 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 size-4">
                  <div className="rounded-[3px] shrink-0 bg-destructive size-1.5" />
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  Failing
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-xs bg-avatar-teal size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    C
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  Charlie
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 size-4">
                  <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M4 13.2V3.6a1.4 1.4 0 0 1 1.4-1.4H12v8.6H5.4A1.4 1.4 0 0 0 4 12.2a1.4 1.4 0 0 0 1.4 1.4H12" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  avazal/avazal
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 size-4">
                  <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <rect x="2.2" y="3.2" width="11.6" height="10.6" rx="2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
                    <path d="M2.2 6.6h11.6M5.4 1.8v2.6M10.6 1.8v2.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Created
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  28 Nov
                </div>
              </div>
              <div className="flex items-center justify-between h-8 mt-3 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                  On
                </div>
                <div className="flex items-center justify-end w-7.5 h-4.5 p-0.5 rounded-[9px] shrink-0 bg-ink">
                  <div className="rounded-[7px] shrink-0 bg-panel size-3.5" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
