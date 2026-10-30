import { Loader2, Square, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { formatTimer } from "@/lib/audio"

interface RecordingBarProps {
  seconds: number
  onStop: () => void
  onCancel: () => void
  stopping?: boolean
  className?: string
}

export function RecordingBar({
  seconds,
  onStop,
  onCancel,
  stopping = false,
  className,
}: RecordingBarProps) {
  return (
    <div
      className={cn(
        "flex min-h-[52px] items-center gap-3 px-3.5 py-2.5",
        className,
      )}
    >
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-destructive" />
      </span>

      <div className="flex h-5 items-center gap-[3px]" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((index) => (
          <span
            key={index}
            className="recording-bar h-4 w-[3px] rounded-full bg-destructive/80"
            style={{ animationDelay: `${index * 90}ms` }}
          />
        ))}
      </div>

      <span className="text-xs font-medium text-destructive">Recording</span>
      <span className="font-mono text-xs tabular-nums text-muted-foreground">
        {formatTimer(seconds)}
      </span>

      <div className="ml-auto flex items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-full text-muted-foreground"
          onClick={onCancel}
          disabled={stopping}
          aria-label="Cancel recording"
        >
          <X />
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          className="h-8 gap-1.5 rounded-full px-3"
          onClick={onStop}
          disabled={stopping}
        >
          {stopping ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Square className="fill-current" />
          )}
          <span>Stop &amp; send</span>
        </Button>
      </div>
    </div>
  )
}
