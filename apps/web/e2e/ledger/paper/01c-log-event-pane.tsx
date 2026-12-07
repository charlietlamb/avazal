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
          <div className="items-center flex shrink-0 h-7.5 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
              <path d="M2 9.2 3.7 3.6a1 1 0 0 1 1-.7h6.6a1 1 0 0 1 1 .7L14 9.2V12a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 12V9.2Zm0 0h3.3l.9 1.6h3.6l.9-1.6H14" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            <div className="grow font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Inbox
            </div>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] font-features-['tnum'] text-ink-subtle text-xs/4">
              5
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M1.5 8h3l2-5 3 10 2-5h3" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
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
      <div className="min-w-0 flex grow basis-[0%] rounded-panel overflow-clip [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-panel">
        <div className="min-w-0 flex flex-col grow basis-[0%] min-h-0">
        <div className="flex items-center h-13 shrink-0 pr-4 pl-3 gap-2 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
          <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="var(--color-icon)" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <rect height="10" rx="2" strokeWidth="1.3" width="12" x="2" y="3" />
              <path d="M6 3v10" strokeWidth="1.3" />
            </svg>
          </div>
          <div className="w-px h-3.5 mr-0.5 shrink-0 bg-line-strong" />
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
            Log
          </div>
          <div className="flex items-center h-6 px-2 shrink-0 rounded-sm border border-border bg-selected">
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-secondary text-xs/4">
              Sample data
            </div>
          </div>
          <div className="grow basis-[0%]" />
          <div className="flex items-center pr-2 gap-1.5">
            <div className="shrink-0 rounded-[3px] [box-shadow:color-mix(in_srgb,var(--color-success)_18%,transparent)_0px_0px_0px_3px] bg-success size-1.5" />
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
              Live
            </div>
          </div>
        </div>
        <div className="flex items-center h-14 shrink-0 pr-4 pl-6 gap-1.5 pt-1">
          <div className="flex items-center w-65 h-7 shrink-0 mr-1 px-2.5 rounded-[7px] gap-2 [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
            <svg width="13" height="13" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="7" cy="7" r="4.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
              <path d="m10.5 10.5 3 3" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
              Search events
            </div>
          </div>
          <div className="flex items-center h-7 px-2 rounded-[7px] gap-1.5">
            <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <path d="M8 3.5v9M3.5 8h9" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
              Filter
            </div>
          </div>
          <div className="grow basis-[0%]" />
          <div className="flex p-0.5 rounded-[7px] bg-alpha-4">
            <div className="flex items-center justify-center w-13 h-6 shrink-0 rounded-[5px] [box-shadow:#FFFFFF1A_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)]">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-xs/4">
                Events
              </div>
            </div>
            <div className="flex items-center justify-center w-13 h-6 shrink-0 rounded-[5px]">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                Chains
              </div>
            </div>
          </div>
          <div className="flex items-center h-7 px-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
              This week
            </div>
            <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
        <div className="min-h-0 flex flex-col grow basis-[0%] pt-1 overflow-clip px-6">
          <div className="flex items-center h-9 px-2 gap-3 shrink-0">
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
              Today
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 rounded-[7px] shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              10:51
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="m12 1.608 12 20.784H0Z" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="shrink-0 size-4.5" />
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Vercel
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                deployed
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  api
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                to
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm gap-1.25 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="rounded-[3px] shrink-0 bg-success size-1.5" />
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  production
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-412
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 rounded-[7px] shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              10:48
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-rose size-4.5">
                <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                  M
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Maya
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                in
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  # eng
                </div>
              </div>
              <div className="min-w-0 grow basis-[0%] text-ellipsis whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5 line-clamp-1">
                has the Linear ingest gone out? Acme are asking
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-412
              </div>
            </div>
          </div>
          <div className="flex flex-col rounded-[7px] [background-color:var(--color-selected)]">
            <div className="flex items-center h-8.5 px-2 shrink-0">
              <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] text-ink-muted text-xs/4">
                10:42
              </div>
              <div className="shrink-0 flex items-center">
                <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                </svg>
              </div>
              <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
              <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
                <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-teal size-4.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    C
                  </div>
                </div>
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Charlie
                </div>
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  merged
                </div>
                <div className="flex items-center h-5 px-1.5 rounded-sm gap-1.25 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                  <svg width="11" height="11" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="4.5" cy="3.5" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                    <circle cx="4.5" cy="12.5" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                    <circle cx="11.5" cy="8" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                    <path d="M4.5 5v6M4.5 5.5c0 2.5 2.5 2.5 5.5 2.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  </svg>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                    #1184 Ledger ingest for Linear
                  </div>
                </div>
              </div>
              <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
                <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  ENG-412
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              10:37
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-cobalt size-4.5">
                <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                  P
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Priya
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                approved
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm gap-1.25 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <svg width="11" height="11" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <circle cx="4.5" cy="3.5" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  <circle cx="4.5" cy="12.5" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  <circle cx="11.5" cy="8" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  <path d="M4.5 5v6M4.5 5.5c0 2.5 2.5 2.5 5.5 2.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                </svg>
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  #1184 Ledger ingest for Linear
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-412
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              10:20
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-gold size-4.5">
                <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                  D
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Dan
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                moved
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  ENG-418 Backfill Slack history
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                to
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm gap-1.25 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="rounded-[3px] shrink-0 bg-warning size-1.5" />
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  In progress
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-418
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              10:04
            </div>
            <div className="items-center flex shrink-0 w-7">
              <div className="shrink-0 rounded-[3px] bg-size-[100%_100%] bg-position-[50%] bg-no-repeat size-3.5" style={{ backgroundImage: 'url(https://app.paper.design/file-assets/01M8Z6DZS7FB74MRE855AEDH5M/2RSQZ5PB11Y9QP15B6CFA8JPPQ.png)' }} />
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="shrink-0 size-4.5" />
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Capy
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                started a session on
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  ENG-418 Backfill Slack history
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-418
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              09:58
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-teal size-4.5">
                <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                  C
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Charlie
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                opened
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm gap-1.25 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <svg width="11" height="11" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <circle cx="4.5" cy="3.5" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  <circle cx="4.5" cy="12.5" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  <circle cx="11.5" cy="12.5" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  <path d="M4.5 5v6M11.5 11V6.5a2 2 0 0 0-2-2H7.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                </svg>
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  #1184 Ledger ingest for Linear
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-412
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              09:44
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-cobalt size-4.5">
                <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                  P
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Priya
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                in
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  # releases
                </div>
              </div>
              <div className="min-w-0 grow basis-[0%] text-ellipsis whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5 line-clamp-1">
                staging is green, cutting the release after lunch
              </div>
            </div>
            <div className="w-37.5 shrink-0" />
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              09:31
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="m12 1.608 12 20.784H0Z" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="shrink-0 size-4.5" />
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Vercel
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                failed to deploy
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  web
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                to
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm gap-1.25 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="rounded-[3px] shrink-0 bg-destructive size-1.5" />
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  staging
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-409
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              09:20
            </div>
            <div className="items-center flex shrink-0 w-7">
              <div className="shrink-0 rounded-[3px] bg-size-[100%_100%] bg-position-[50%] bg-no-repeat size-3.5" style={{ backgroundImage: 'url(https://app.paper.design/file-assets/01M8Z6DZS7FB74MRE855AEDH5M/2RSQZ5PB11Y9QP15B6CFA8JPPQ.png)' }} />
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="shrink-0 size-4.5" />
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Capy
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                started a session on
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  ENG-412 Ledger ingest for Linear
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-412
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
              17:22
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-teal size-4.5">
                <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                  C
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Charlie
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                created
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  ENG-412 Ledger ingest for Linear
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-412
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              16:58
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-gold size-4.5">
                <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                  D
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Dan
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                in
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  # eng
                </div>
              </div>
              <div className="min-w-0 grow basis-[0%] text-ellipsis whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5 line-clamp-1">
                webhook retries are firing twice on refunds, picking it up
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-409
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              16:40
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-gold size-4.5">
                <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                  D
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Dan
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                created
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  ENG-409 Retry failed webhooks once
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-409
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              15:12
            </div>
            <div className="shrink-0 flex items-center">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-cobalt size-4.5">
                <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                  P
                </div>
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Priya
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                merged
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm gap-1.25 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <svg width="11" height="11" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <circle cx="4.5" cy="3.5" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  <circle cx="4.5" cy="12.5" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  <circle cx="11.5" cy="8" r="1.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                  <path d="M4.5 5v6M4.5 5.5c0 2.5 2.5 2.5 5.5 2.5" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.5" />
                </svg>
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  #1176 Blind index for Slack search
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-398
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0">
            <div className="w-13 shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              14:30
            </div>
            <div className="items-center flex shrink-0 w-7">
              <div className="shrink-0 rounded-[3px] bg-size-[100%_100%] bg-position-[50%] bg-no-repeat size-3.5" style={{ backgroundImage: 'url(https://app.paper.design/file-assets/01M8Z6DZS7FB74MRE855AEDH5M/2RSQZ5PB11Y9QP15B6CFA8JPPQ.png)' }} />
            </div>
            <div className="shrink-0 w-px h-3.5 mx-2 bg-line-strong" />
            <div className="min-w-0 flex items-center grow basis-[0%] overflow-clip gap-1.5">
              <div className="shrink-0 size-4.5" />
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Capy
              </div>
              <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                finished a session on
              </div>
              <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                  ENG-398 Blind index for Slack search
                </div>
              </div>
            </div>
            <div className="w-37.5 shrink-0 flex items-center justify-end gap-1.5">
              <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                ENG-398
              </div>
            </div>
          </div>
          <div className="flex items-center h-8.5 px-2 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
            No earlier events
          </div>
        </div>
        </div>
        <div className="flex flex-col w-110 shrink-0 [box-shadow:var(--color-border-subtle)_0.5px_0px_0px_inset] bg-panel">
          <div className="flex items-center h-13 shrink-0 pr-3 pl-5 gap-2 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
            <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
              Pull request merged
            </div>
            <div className="grow" />
            <div className="flex items-center justify-center rounded-[7px] shrink-0 size-7">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M4 10l4-4 4 4" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="flex items-center justify-center rounded-[7px] shrink-0 size-7">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M4 6l4 4 4-4" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="flex items-center justify-center rounded-[7px] shrink-0 size-7">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M9.5 3H13v3.5M13 3L8.5 7.5M6.5 13H3V9.5M3 13l4.5-4.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="flex items-center justify-center rounded-[7px] shrink-0 size-7">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <div className="flex flex-col grow min-h-0 pt-6 pb-5 gap-6 pl-6 pr-8.5">
            <div className="flex flex-col gap-2.5">
              <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-page/6.5">
                #1184 Ledger ingest for Linear
              </div>
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <div className="flex items-center justify-center rounded-[5px] shrink-0 bg-avatar-teal size-4.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    C
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Charlie
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  merged
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  #1184
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  into
                </div>
                <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink text-xs/4">
                  main
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  as
                </div>
                <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink text-xs/4">
                  a3f9c21
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  · Today at 10:42
                </div>
              </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Repository
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  avazal/avazal
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Branch
                </div>
                <div className="flex items-center">
                  <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink text-xs/4">
                    charlie/ledger-linear
                  </div>
                  <div className="px-1.5">
                    <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                      →
                    </div>
                  </div>
                  <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink text-xs/4">
                    main
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Fixes
                </div>
                <div className="flex items-center h-5 px-1.5 rounded-sm [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-alpha-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-xs/4">
                    ENG-412
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Commit
                </div>
                <div className="font-['Geist_Mono',system-ui,sans-serif] text-ink text-xs/4">
                  a3f9c21
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  State
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  merged
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center h-7 gap-1.5 shrink-0">
                <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                  ENG-412
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Ledger ingest for Linear
                </div>
                <div className="grow h-px" />
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  7 events
                </div>
              </div>
              <div className="flex flex-col relative">
                <div className="absolute left-2.5 w-px bg-line-strong inset-y-4" />
                <div className="flex items-center h-8 shrink-0 pr-2 pl-1 rounded-[7px] gap-2.5 relative">
                  <div className="ml-0.5 shrink-0 rounded-full [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2.25" />
                  <div className="flex items-center justify-center shrink-0 rounded-xs bg-avatar-teal size-4">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                      C
                    </div>
                  </div>
                  <div className="shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
                    Charlie
                  </div>
                  <div className="grow basis-[0%] min-w-0 truncate font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    created the ticket
                  </div>
                  <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                    Wed 17:22
                  </div>
                </div>
                <div className="flex items-center h-8 shrink-0 pr-2 pl-1 rounded-[7px] gap-2.5 relative">
                  <div className="ml-0.5 shrink-0 rounded-full [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2.25" />
                  <div className="shrink-0 size-4" />
                  <div className="shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
                    Capy
                  </div>
                  <div className="grow basis-[0%] min-w-0 truncate font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    picked it up in a session
                  </div>
                  <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                    Thu 09:20
                  </div>
                </div>
                <div className="flex items-center h-8 shrink-0 pr-2 pl-1 rounded-[7px] gap-2.5 relative">
                  <div className="ml-0.5 shrink-0 rounded-full [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2.25" />
                  <div className="flex items-center justify-center shrink-0 rounded-xs bg-avatar-teal size-4">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                      C
                    </div>
                  </div>
                  <div className="shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
                    Charlie
                  </div>
                  <div className="grow basis-[0%] min-w-0 truncate font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    opened pull request #1184 from the session
                  </div>
                  <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                    Thu 09:58
                  </div>
                </div>
                <div className="flex items-center h-8 shrink-0 pr-2 pl-1 rounded-[7px] gap-2.5 relative">
                  <div className="ml-0.5 shrink-0 rounded-full [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2.25" />
                  <div className="flex items-center justify-center shrink-0 rounded-xs bg-avatar-cobalt size-4">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                      P
                    </div>
                  </div>
                  <div className="shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
                    Priya
                  </div>
                  <div className="grow basis-[0%] min-w-0 truncate font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    approved #1184
                  </div>
                  <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                    Thu 10:37
                  </div>
                </div>
                <div className="flex items-center h-8 shrink-0 pr-2 pl-1 rounded-[7px] gap-2.5 relative bg-alpha-4">
                  <div className="ml-0.5 shrink-0 rounded-full bg-ink size-2.25" />
                  <div className="flex items-center justify-center shrink-0 rounded-xs bg-avatar-teal size-4">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                      C
                    </div>
                  </div>
                  <div className="shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                    Charlie
                  </div>
                  <div className="grow basis-[0%] min-w-0 truncate font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    merged #1184 into main as a3f9c21
                  </div>
                  <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] text-ink-muted text-xs/4">
                    Thu 10:42
                  </div>
                </div>
                <div className="flex items-center h-8 shrink-0 pr-2 pl-1 rounded-[7px] gap-2.5 relative">
                  <div className="ml-0.5 shrink-0 rounded-full [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2.25" />
                  <div className="flex items-center justify-center shrink-0 rounded-xs bg-avatar-rose size-4">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                      M
                    </div>
                  </div>
                  <div className="shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
                    Maya
                  </div>
                  <div className="grow basis-[0%] min-w-0 truncate font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    asked about it in # eng
                  </div>
                  <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                    Thu 10:48
                  </div>
                </div>
                <div className="flex items-center h-8 shrink-0 pr-2 pl-1 rounded-[7px] gap-2.5 relative">
                  <div className="ml-0.5 shrink-0 rounded-full [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2.25" />
                  <div className="shrink-0 size-4" />
                  <div className="shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
                    Vercel
                  </div>
                  <div className="grow basis-[0%] min-w-0 truncate font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                    deployed api to production
                  </div>
                  <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                    Thu 10:51
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center h-14 shrink-0 px-5 gap-1.5 [box-shadow:var(--color-border-subtle)_0px_0.5px_0px_inset]">
            <div className="flex items-center h-7 px-2.5 rounded-md gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
              <svg width="13" height="13" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-ink-muted)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Open chain
              </div>
            </div>
            <div className="flex items-center h-7 px-2.5 rounded-md">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                View on GitHub
              </div>
            </div>
            <div className="flex items-center h-7 px-2.5 rounded-md">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                Copy JSON
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
