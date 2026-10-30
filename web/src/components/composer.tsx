import { useEffect, useRef, useState } from "react"
import {
  ArrowUp,
  AudioLines,
  Ear,
  FileAudio,
  Loader2,
  Mic,
} from "lucide-react"

import { RecordingBar } from "@/components/recording-bar"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { Recorder } from "@/hooks/use-recorder"
import { cn } from "@/lib/utils"

interface ComposerProps {
  busy: boolean
  status: string | null
  sttLabel: string
  ttsLabel: string
  recorder: Recorder
  onSend: (text: string) => boolean
  onAudioFile: (file: File) => void
  onStopRecording: () => void
  onStartRecording: () => void
}

export function Composer({
  busy,
  status,
  sttLabel,
  ttsLabel,
  recorder,
  onSend,
  onAudioFile,
  onStopRecording,
  onStartRecording,
}: ComposerProps) {
  const [value, setValue] = useState("")
  const [dragging, setDragging] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = "0px"
    textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, 52), 200)}px`
  }, [value])

  const submit = () => {
    const text = value.trim()
    if (!text || busy || recorder.isRecording) return
    const accepted = onSend(text)
    if (accepted) setValue("")
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return
    if (event.nativeEvent.isComposing) return
    event.preventDefault()
    submit()
  }

  const handleFile = (file: File | undefined) => {
    if (!file) return
    onAudioFile(file)
  }

  const isRequesting = recorder.phase === "requesting"

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-4 pt-2 md:px-8 md:pb-6">
      {busy && status ? (
        <div className="mb-2 flex items-center gap-2 px-1 text-xs text-muted-foreground animate-fade-up">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{status}</span>
        </div>
      ) : null}

      <div
        className={cn(
          "relative rounded-2xl border bg-background shadow-sm transition-all focus-within:border-foreground/20 focus-within:shadow-md",
          recorder.isRecording && "border-destructive/30 bg-destructive/[0.02]",
          dragging && "border-foreground/30 ring-2 ring-ring/20",
          busy && "bg-muted/20",
        )}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files")) {
            event.preventDefault()
            setDragging(true)
          }
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          if (busy || recorder.isRecording) return
          handleFile(event.dataTransfer.files?.[0])
        }}
      >
        {dragging ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl border border-dashed border-foreground/25 bg-background/90 text-sm font-medium text-muted-foreground backdrop-blur-sm">
            <FileAudio className="mr-2 h-4 w-4" />
            Drop audio to transcribe
          </div>
        ) : null}

        {recorder.isRecording ? (
          <RecordingBar
            seconds={recorder.seconds}
            onStop={onStopRecording}
            onCancel={recorder.cancel}
            stopping={recorder.phase === "stopping"}
          />
        ) : isRequesting ? (
          <div className="flex min-h-[52px] items-center gap-2 px-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Requesting microphone…
          </div>
        ) : (
          <Textarea
            ref={textareaRef}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message your assistant…"
            rows={1}
            aria-label="Message"
            className="min-h-[52px] resize-none border-0 bg-transparent px-4 pb-1 pt-3.5 text-[15px] leading-relaxed shadow-none placeholder:text-muted-foreground/70 focus-visible:ring-0"
          />
        )}

        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
          <div className="flex min-w-0 items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
                    onClick={onStartRecording}
                    disabled={busy || recorder.isRecording || isRequesting}
                    aria-label="Record a message"
                  >
                    {isRequesting ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Mic />
                    )}
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>Record a message</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
                    onClick={() => fileRef.current?.click()}
                    disabled={busy || recorder.isRecording || isRequesting}
                    aria-label="Upload audio"
                  >
                    <FileAudio />
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>Upload audio</TooltipContent>
            </Tooltip>

            <input
              ref={fileRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(event) => {
                handleFile(event.target.files?.[0])
                event.target.value = ""
              }}
            />

            <div className="ml-1 hidden min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground/80 sm:flex">
              <Ear className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[110px] truncate">{sttLabel}</span>
              <span className="text-border">/</span>
              <AudioLines className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[120px] truncate">{ttsLabel}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-[11px] text-muted-foreground/70 sm:inline">
              Enter to send
            </span>
            <Button
              type="button"
              size="icon"
              className="h-8 w-8 rounded-full shadow-sm"
              onClick={submit}
              disabled={!value.trim() || busy || recorder.isRecording}
              aria-label="Send message"
            >
              <ArrowUp />
            </Button>
          </div>
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-muted-foreground/70">
        Speech stays on this device. Only the reply goes to the cloud.
      </p>
    </div>
  )
}
