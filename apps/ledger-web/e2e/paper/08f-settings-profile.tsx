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
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="8" cy="5.6" r="2.6" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" />
              <path d="M3 13.6c.7-2.4 2.6-3.7 5-3.7s4.3 1.3 5 3.7" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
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
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="6" cy="5.5" r="2.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M1.8 13c.6-2.2 2.2-3.3 4.2-3.3s3.6 1.1 4.2 3.3M10.6 3.4a2.3 2.3 0 0 1 0 4.3M12 9.9c1.2.5 1.9 1.5 2.2 3.1" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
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
            Profile
          </div>
        </div>
        <div className="flex justify-center min-h-0 grow basis-[0%] pt-10">
          <div className="flex flex-col w-160 shrink-0 gap-8">
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Details
                </div>
              </div>
              <div className="flex items-center h-12 gap-3 shrink-0">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Photo
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-md bg-avatar-teal size-7">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-xs/4">
                    C
                  </div>
                </div>
                <div className="flex items-center h-7 px-2.5 rounded-[7px] [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                    Replace
                  </div>
                </div>
              </div>
              <div className="flex items-center h-12 gap-3 shrink-0">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Name
                </div>
                <div className="flex items-center w-60 h-8 shrink-0 px-3 rounded-md [box-shadow:#FFFFFF24_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)]">
                  <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                    Charlie Lamb
                  </div>
                </div>
              </div>
              <div className="flex items-center h-12 gap-3 shrink-0">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Email
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                  charlie@autumn.dev
                </div>
              </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Passkeys
                </div>
                <div className="flex items-center h-7 px-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <svg width="12" height="12" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="M224,128a8,8,0,0,1-8,8H136v80a8,8,0,0,1-16,0V136H40a8,8,0,0,1,0-16h80V40a8,8,0,0,1,16,0v80h80A8,8,0,0,1,224,128Z" fill="var(--color-icon)" />
                  </svg>
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                    Add passkey
                  </div>
                </div>
              </div>
              <div className="flex items-center h-11 gap-2.5 shrink-0">
                <div className="flex items-center justify-center shrink-0 rounded-sm [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset] size-5">
                  <svg width="12" height="12" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M216.57,39.43A80,80,0,0,0,83.91,120.78L28.69,176A15.86,15.86,0,0,0,24,187.31V216a16,16,0,0,0,16,16H72a8,8,0,0,0,8-8V208H96a8,8,0,0,0,8-8V184h16a8,8,0,0,0,5.66-2.34l9.56-9.57A79.73,79.73,0,0,0,160,176h.1A80,80,0,0,0,216.57,39.43ZM224,98.1c-1.09,34.09-29.750,61.86-63.89,61.9H160a63.7,63.7,0,0,1-23.65-4.51,8,8,0,0,0-8.84,1.68L116.69,168H96a8,8,0,0,0-8,8v16H72a8,8,0,0,0-8,8v16H40V187.31l58.83-58.82a8,8,0,0,0,1.68-8.84A63.72,63.72,0,0,1,96,95.92c0-34.14,27.81-62.8,61.9-63.89A64,64,0,0,1,224,98.1ZM192,76a12,12,0,1,1-12-12A12,12,0,0,1,192,76Z" fill="var(--color-icon)" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  iCloud Keychain
                </div>
                <div className="w-22 shrink-0 text-right font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  2h ago
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
              <div className="flex items-center h-11 gap-2.5 shrink-0">
                <div className="flex items-center justify-center shrink-0 rounded-sm [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset] size-5">
                  <svg width="12" height="12" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M216.57,39.43A80,80,0,0,0,83.91,120.78L28.69,176A15.86,15.86,0,0,0,24,187.31V216a16,16,0,0,0,16,16H72a8,8,0,0,0,8-8V208H96a8,8,0,0,0,8-8V184h16a8,8,0,0,0,5.66-2.34l9.56-9.57A79.73,79.73,0,0,0,160,176h.1A80,80,0,0,0,216.57,39.43ZM224,98.1c-1.09,34.09-29.75,61.86-63.89,61.9H160a63.7,63.7,0,0,1-23.65-4.51,8,8,0,0,0-8.84,1.68L116.69,168H96a8,8,0,0,0-8,8v16H72a8,8,0,0,0-8,8v16H40V187.31l58.830-58.82a8,8,0,0,0,1.68-8.84A63.72,63.72,0,0,1,96,95.92c0-34.14,27.81-62.8,61.9-63.89A64,64,0,0,1,224,98.1ZM192,76a12,12,0,1,1-12-12A12,12,0,0,1,192,76Z" fill="var(--color-icon)" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  1Password
                </div>
                <div className="w-22 shrink-0 text-right font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  2w ago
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
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Sessions
                </div>
                <div className="flex items-center h-7 px-2.5 rounded-[7px] [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                    Sign out other sessions
                  </div>
                </div>
              </div>
              <div className="flex items-center h-11 gap-2.5 shrink-0">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <svg width="16" height="16" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M232,168h-8V72a24,24,0,0,0-24-24H56A24,24,0,0,0,32,72v96H24a8,8,0,0,0-8,8v16a24,24,0,0,0,24,24H216a24,24,0,0,0,24-24V176A8,8,0,0,0,232,168ZM48,72a8,8,0,0,1,8-8H200a8,8,0,0,1,8,8v96H48ZM224,192a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8v-8H224Z" fill="var(--color-icon)" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Chrome on macOS
                </div>
                <div className="flex items-center w-22 justify-end shrink-0 gap-1.5">
                  <div className="rounded-[3px] shrink-0 bg-success size-1.5" />
                  <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    This device
                  </div>
                </div>
                <div className="shrink-0 size-7" />
              </div>
              <div className="flex items-center h-11 gap-2.5 shrink-0">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <svg width="16" height="16" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M176,16H80A24,24,0,0,0,56,40V216a24,24,0,0,0,24,24h96a24,24,0,0,0,24-24V40A24,24,0,0,0,176,16ZM72,64H184V192H72Zm8-32h96a8,8,0,0,1,8,8v8H72V40A8,8,0,0,1,80,32Zm96,192H80a8,8,0,0,1-8-8v-8H184v8A8,8,0,0,1,176,224Z" fill="var(--color-icon)" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Safari on iOS
                </div>
                <div className="w-22 shrink-0 text-right font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  2d ago
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
              <div className="flex items-center h-11 gap-2.5 shrink-0">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <svg width="16" height="16" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M232,168h-8V72a24,24,0,0,0-24-24H56A24,24,0,0,0,32,72v96H24a8,8,0,0,0-8,8v16a24,24,0,0,0,24,24H216a24,24,0,0,0,24-24V176A8,8,0,0,0,232,168ZM48,72a8,8,0,0,1,8-8H200a8,8,0,0,1,8,8v96H48ZM224,192a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8v-8H224Z" fill="var(--color-icon)" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Avazal for Mac
                </div>
                <div className="w-22 shrink-0 text-right font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  5d ago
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
          </div>
        </div>
      </div>
    </div>
  );
}
