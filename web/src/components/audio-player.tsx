import { useCallback, useEffect, useRef, useState } from "react"
import { Download, Loader2, Pause, Play, Volume2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { formatDuration } from "@/lib/audio"

interface AudioPlayerProps {
  src: string
  autoPlay?: boolean
  className?: string
  compact?: boolean
  label?: string
}

export function AudioPlayer({
  src,
  autoPlay = false,
  className,
  compact = false,
  label,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [duration, setDuration] = useState(0)
  const [current, setCurrent] = useState(0)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    setPlaying(false)
    setLoading(false)
    setDuration(0)
    setCurrent(0)
    audio.pause()
    audio.currentTime = 0
    audio.load()

    if (!autoPlay) return

    let cancelled = false
    const attempt = () => {
      if (cancelled) return
      setLoading(true)
      void audio
        .play()
        .then(() => {
          if (!cancelled) setPlaying(true)
        })
        .catch(() => {
          // Browsers can block autoplay. The play button is the fallback.
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }

    const onCanPlay = () => attempt()
    audio.addEventListener("canplay", onCanPlay, { once: true })
    attempt()

    return () => {
      cancelled = true
      audio.removeEventListener("canplay", onCanPlay)
    }
  }, [src, autoPlay])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      setLoading(true)
      void audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false))
        .finally(() => setLoading(false))
    } else {
      audio.pause()
    }
  }, [])

  const seek = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const audio = audioRef.current
      if (!audio || !duration) return
      const rect = event.currentTarget.getBoundingClientRect()
      const ratio = Math.min(
        1,
        Math.max(0, (event.clientX - rect.left) / rect.width),
      )
      audio.currentTime = ratio * duration
      setCurrent(audio.currentTime)
    },
    [duration],
  )

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const audio = audioRef.current
      if (!audio || !duration) return
      if (event.key === "ArrowRight") {
        event.preventDefault()
        audio.currentTime = Math.min(duration, audio.currentTime + 5)
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        audio.currentTime = Math.max(0, audio.currentTime - 5)
      } else if (event.key === "Home") {
        event.preventDefault()
        audio.currentTime = 0
      } else if (event.key === "End") {
        event.preventDefault()
        audio.currentTime = duration
      }
    },
    [duration],
  )

  const progress = duration > 0 ? Math.min(100, (current / duration) * 100) : 0

  const progressBar = (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Audio progress"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(current)}
      onClick={seek}
      onKeyDown={onKeyDown}
      className="group relative flex h-4 w-full cursor-pointer items-center"
    >
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
        <div
          className="h-full rounded-full bg-foreground/75 transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>
      <span
        className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{ left: `${progress}%` }}
      />
    </div>
  )

  return (
    <div
      className={cn(
        "flex min-w-0 items-center",
        compact
          ? "w-fit max-w-full gap-2 rounded-full border border-border/70 bg-background/60 py-1 pl-1 pr-2"
          : "gap-3 rounded-xl border border-border/70 bg-muted/30 p-3",
        className,
      )}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setCurrent(0)
        }}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration
          setDuration(Number.isFinite(value) ? value : 0)
        }}
      />

      <Button
        type="button"
        variant={compact ? "ghost" : "secondary"}
        size="icon"
        aria-label={playing ? "Pause audio" : "Play audio"}
        onClick={toggle}
        className={cn(
          "shrink-0 rounded-full",
          compact ? "h-7 w-7" : "h-9 w-9",
        )}
      >
        {loading ? (
          <Loader2 className="animate-spin" />
        ) : playing ? (
          <Pause className="fill-current" />
        ) : (
          <Play className="fill-current pl-0.5" />
        )}
      </Button>

      {compact ? (
        <>
          {label ? (
            <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:inline">
              {label}
            </span>
          ) : (
            <Volume2 className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground sm:block" />
          )}
          <div className="w-24 shrink-0 sm:w-36">{progressBar}</div>
          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
            {formatDuration(current)} / {formatDuration(duration)}
          </span>
        </>
      ) : (
        <>
          <Volume2 className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-medium text-muted-foreground">
                {label ?? "Generated audio"}
              </span>
              <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                {formatDuration(current)} / {formatDuration(duration)}
              </span>
            </div>
            {progressBar}
          </div>
        </>
      )}

      <a
        href={src}
        download={`voice-${Date.now()}.wav`}
        aria-label="Download audio"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
          compact ? "h-6 w-6" : "h-8 w-8",
        )}
      >
        <Download className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
      </a>
    </div>
  )
}
