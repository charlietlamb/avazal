export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip w-360 h-225 pr-2 py-2 bg-background antialiased text-xs/4">
      <div className="flex flex-col shrink-0 w-58 py-1 px-3">
        <div className="flex items-center h-10 shrink-0 px-2 gap-2">
          <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
            <path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-sm/5">
            Settings
          </div>
        </div>
        <div className="flex items-center h-7 mt-2.5 shrink-0 px-2">
          <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
            Account
          </div>
        </div>
        <div className="flex flex-col gap-px">
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="8" cy="5.6" r="2.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M3 13.6c.7-2.4 2.6-3.7 5-3.7s4.3 1.3 5 3.7" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Profile
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <path d="M4.2 10.8V7.2a3.8 3.8 0 0 1 7.6 0v3.6l1.2 1.6H3l1.2-1.6ZM6.6 14.2h2.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Notifications
            </div>
          </div>
        </div>
        <div className="flex items-center h-7 mt-5 shrink-0 px-2">
          <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
            Workspace
          </div>
        </div>
        <div className="flex flex-col gap-px">
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <path d="M2.5 5h6M12.5 5h1M2.5 11h1M7.5 11h6" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="10.5" cy="5" r="1.7" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <circle cx="5.5" cy="11" r="1.7" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              General
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="6" cy="5.5" r="2.3" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" />
              <path d="M1.8 13c.6-2.2 2.2-3.3 4.2-3.3s3.6 1.1 4.2 3.3M10.6 3.4a2.3 2.3 0 0 1 0 4.3M12 9.9c1.2.5 1.9 1.5 2.2 3.1" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
              Members
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <rect x="2" y="3.2" width="12" height="9.6" rx="2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <circle cx="6" cy="7.2" r="1.4" fill="none" stroke="var(--color-icon)" strokeWidth="1.3" />
              <path d="M4 10.6c.4-.8 1.1-1.2 2-1.2s1.6.4 2 1.2M9.8 6.8h2.4M9.8 9.4h1.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              People
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="5.4" cy="10.6" r="2.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M7.3 8.7 13 3M11.2 4.8l1.6 1.6M9.6 6.4l1.3 1.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              API keys
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <ellipse cx="8" cy="4" rx="5" ry="1.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M3 4v8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8V4M3 8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Data
            </div>
          </div>
        </div>
        <div className="grow basis-[0%]" />
        <div className="flex items-center h-10 mt-0.5 shrink-0 px-2 gap-2.5">
          <div className="flex items-center justify-center shrink-0 rounded-sm bg-avatar-teal size-5">
            <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
              C
            </div>
          </div>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
            Charlie Lamb
          </div>
        </div>
      </div>
      <div className="min-w-0 flex flex-col grow basis-[0%] rounded-panel overflow-clip [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-panel">
        <div className="flex items-center h-13 shrink-0 pr-4 pl-6 gap-2 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
            Members
          </div>
        </div>
        <div className="flex justify-center min-h-0 grow basis-[0%] pt-10">
          <div className="flex flex-col w-160 shrink-0 gap-8">
            <div className="flex items-center h-7 shrink-0 gap-2">
              <div className="flex items-center w-65 h-7 shrink-0 px-2.5 rounded-[7px] gap-2 [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
                <svg width="13" height="13" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <circle cx="7" cy="7" r="4.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                  <path d="m10.5 10.5 3 3" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Search members
                </div>
              </div>
              <div className="grow basis-[0%]" />
              <div className="flex items-center h-7 px-2.5 rounded-[7px] gap-1.5 bg-brand">
                <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M8 3.5v9M3.5 8h9" fill="none" stroke="var(--color-primary-foreground)" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-primary-foreground text-label/4.5">
                  Invite
                </div>
              </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Members
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-sm bg-avatar-teal size-5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                    C
                  </div>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Charlie Lamb
                </div>
                <div className="flex items-center w-28 h-7 shrink-0 pr-2 pl-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                    Owner
                  </div>
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="shrink-0 size-7" />
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-sm bg-avatar-cobalt size-5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                    P
                  </div>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Priya Raman
                </div>
                <div className="flex items-center w-28 h-7 shrink-0 pr-2 pl-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                    Admin
                  </div>
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-sm bg-avatar-gold size-5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                    D
                  </div>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Dan Okafor
                </div>
                <div className="flex items-center w-28 h-7 shrink-0 pr-2 pl-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                    Member
                  </div>
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-sm bg-avatar-rose size-5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                    M
                  </div>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Maya Chen
                </div>
                <div className="flex items-center w-28 h-7 shrink-0 pr-2 pl-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                    Member
                  </div>
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-sm bg-avatar-leaf size-5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                    S
                  </div>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Sam Patel
                </div>
                <div className="flex items-center w-28 h-7 shrink-0 pr-2 pl-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                    Member
                  </div>
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Invited
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-sm [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset] size-5">
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <rect x="2" y="3.5" width="12" height="9" rx="1.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                    <path d="m2.8 4.6 5.2 4 5.2-4" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                  lena@autumn.dev
                </div>
                <div className="flex items-center h-7 shrink-0 px-2 rounded-[7px]">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                    Resend
                  </div>
                </div>
                <div className="flex items-center w-28 h-7 shrink-0 pr-2 pl-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                    Member
                  </div>
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="m4 4 8 8M12 4l-8 8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
