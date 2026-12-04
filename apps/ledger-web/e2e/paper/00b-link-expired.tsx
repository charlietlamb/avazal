export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip flex-col bg-primary-foreground antialiased text-xs/4">
      <div className="flex flex-col items-center w-360 h-225 px-6 shrink-0 bg-background">
        <div className="flex items-center justify-center grow basis-[0%] pb-10">
          <div className="flex flex-col items-start w-95 gap-7 shrink-0">
            <svg width="28" height="28" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <path d="M9.75 1L14.25 1L16.75 3.5L14.25 5L15.25 6.25L14 7.5L10 7.5L8.75 6.25L9.75 5L7.25 3.5ZM20.4 4.55L22.65 8.45L21.74 11.86L19.19 10.45L18.6 11.94L16.9 11.48L14.9 8.02L15.35 6.31L16.94 6.55L16.99 3.64ZM22.65 15.55L20.4 19.45L16.99 20.36L16.94 17.45L15.35 17.69L14.9 15.98L16.9 12.52L18.6 12.06L19.19 13.55L21.74 12.14ZM14.25 23L9.75 23L7.25 20.5L9.75 19L8.75 17.75L10 16.5L14 16.5L15.25 17.75L14.25 19L16.75 20.5ZM3.6 19.45L1.35 15.55L2.26 12.14L4.81 13.55L5.4 12.06L7.1 12.52L9.1 15.98L8.65 17.69L7.06 17.45L7.01 20.36ZM1.35 8.45L3.6 4.55L7.01 3.64L7.06 6.55L8.65 6.31L9.1 8.02L7.1 11.48L5.4 11.94L4.81 10.45L2.26 11.86Z" fill="var(--color-ink)" />
            </svg>
            <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-page/7">
              This link has expired
            </div>
            <div className="flex flex-col [width:100%] gap-3">
              <div className="flex items-center h-9 px-3 rounded-md shrink-0 [box-shadow:#FFFFFF24_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)]">
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-sm/5">
                  charlie@autumn.dev
                </div>
              </div>
              <div className="flex items-center justify-center h-9 rounded-md gap-2 shrink-0 bg-brand">
                <svg width="16" height="16" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M224,48H32a8,8,0,0,0-8,8V192a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A8,8,0,0,0,224,48ZM203.43,64,128,133.15,52.57,64ZM216,192H40V74.19l82.59,75.71a8,8,0,0,0,10.82,0L216,74.19V192Z" fill="var(--color-primary-foreground)" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-primary-foreground text-sm/5">
                  Send a new link
                </div>
              </div>
              <div className="flex items-center h-7 gap-3 shrink-0">
                <div className="h-[0.5px] grow basis-[0%] [background-color:var(--color-hairline)]" />
                <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
                  or
                </div>
                <div className="h-[0.5px] grow basis-[0%] [background-color:var(--color-hairline)]" />
              </div>
              <div className="flex items-center justify-center h-9 shrink-0 rounded-md gap-2 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                <svg width="16" height="16" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" fill="#EA4335" />
                  <path d="M46.98 24.55c0-1.57-.15-3.090-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" fill="#4285F4" />
                  <path d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" fill="#FBBC05" />
                  <path d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" fill="#34A853" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                  Continue with Google
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center pb-6 gap-5">
          <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
            Privacy
          </div>
          <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
            Terms
          </div>
        </div>
      </div>
    </div>
  );
}
