export function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <img src="/favicon.svg" alt="" className="size-8" />
      {!compact && (
        <div className="leading-tight">
          <p className="text-sm font-semibold">Digital Khata</p>
          <p className="text-[11px] text-muted">Smart Udhaar Manager</p>
        </div>
      )}
    </div>
  )
}
