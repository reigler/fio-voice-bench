import { useEffect, useRef } from "react"
import {
  ArrowRight,
  AudioLines,
  Ear,
  FlaskConical,
  Menu,
  Mic,
  Settings2,
  Sparkles,
} from "lucide-react"
import { toast } from "sonner"

import { ChatMessage } from "@/components/chat-message"
import { Composer } from "@/components/composer"
import {
  MobileModelPicker,
  ModelPickers,
} from "@/components/model-picker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useRecorder } from "@/hooks/use-recorder"
import type {
  ChatMessage as ChatMessageType,
  ModelsResponse,
  Settings,
  TTSSelection,
} from "@/lib/types"
import {
  getSttModel,
  ttsSelectionLabel,
} from "@/lib/models"

interface ChatViewProps {
  models: ModelsResponse
  messages: ChatMessageType[]
  settings: Settings
  sttModel: string
  tts: TTSSelection
  busy: boolean
  status: string | null
  onSttChange: (value: string) => void
  onTtsChange: (value: TTSSelection) => void
  onSend: (text: string) => boolean
  onAudio: (blob: Blob, name?: string) => Promise<void> | void
  onOpenSettings: () => void
  onOpenSidebar: () => void
  onOpenLab: () => void
}

const SUGGESTIONS = [
  "Tell me a short joke about robots.",
  "What makes a good voice assistant reply?",
  "Explain local text-to-speech in one sentence.",
]

export function ChatView({
  models,
  messages,
  settings,
  sttModel,
  tts,
  busy,
  status,
  onSttChange,
  onTtsChange,
  onSend,
  onAudio,
  onOpenSettings,
  onOpenSidebar,
  onOpenLab,
}: ChatViewProps) {
  const bottomRef = useRef<HTMLDivElement>(null)

  const recorder = useRecorder({
    maxSeconds: 60,
    onMaxDuration: (blob) => {
      void onAudio(blob, "Recording")
    },
  })

  const sttLabel = getSttModel(models, sttModel)?.label ?? sttModel
  const ttsLabel = ttsSelectionLabel(models, tts)

  const firstUser = messages.find(
    (message) => message.role === "user" && !message.error,
  )
  const turns = messages.filter((message) => message.role === "user").length
  const title = firstUser
    ? truncate(firstUser.content.replace(/\s+/g, " "), 52)
    : "New conversation"
  const subtitle =
    turns > 0
      ? `${turns} ${turns === 1 ? "message" : "messages"} · local speech`
      : "Speech-first chat"

  const latest = messages[messages.length - 1]

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: messages.length > 1 ? "smooth" : "auto",
      block: "end",
    })
  }, [
    messages.length,
    latest?.content,
    latest?.audioUrl,
    latest?.pending,
    status,
  ])

  const startRecording = async () => {
    if (busy) return
    try {
      await recorder.start()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not start recording.",
      )
    }
  }

  const stopAndSend = async () => {
    const blob = await recorder.stop()
    if (blob) await onAudio(blob, "Recording")
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 md:px-8">
        <div className="flex min-w-0 items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 md:hidden"
            onClick={onOpenSidebar}
            aria-label="Open navigation"
          >
            <Menu />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-[13px] font-medium leading-tight">
              {title}
            </h1>
            <p className="truncate text-[11px] leading-tight text-muted-foreground">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <ModelPickers
            models={models}
            stt={sttModel}
            tts={tts}
            onSttChange={onSttChange}
            onTtsChange={onTtsChange}
          />
          <div className="lg:hidden">
            <MobileModelPicker
              models={models}
              stt={sttModel}
              tts={tts}
              onSttChange={onSttChange}
              onTtsChange={onTtsChange}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground"
            onClick={onOpenSettings}
            aria-label="Settings"
          >
            <Settings2 />
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-slim">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 md:px-8">
          {messages.length === 0 ? (
            <EmptyState
              sttLabel={sttLabel}
              ttsLabel={ttsLabel}
              onSuggestion={onSend}
              onRecord={startRecording}
              onOpenLab={onOpenLab}
              recording={recorder.isRecording}
            />
          ) : (
            <div className="flex-1 space-y-7 py-6 md:py-10">
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  autoPlay={settings.autoPlay}
                />
              ))}
            </div>
          )}
          <div ref={bottomRef} className="h-1 shrink-0" />
        </div>
      </div>

      <Composer
        busy={busy}
        status={status}
        sttLabel={sttLabel}
        ttsLabel={ttsLabel}
        recorder={recorder}
        onSend={onSend}
        onAudioFile={(file) => {
          void onAudio(file, file.name)
        }}
        onStopRecording={stopAndSend}
        onStartRecording={startRecording}
      />
    </div>
  )
}

function EmptyState({
  sttLabel,
  ttsLabel,
  onSuggestion,
  onRecord,
  onOpenLab,
  recording,
}: {
  sttLabel: string
  ttsLabel: string
  onSuggestion: (text: string) => void
  onRecord: () => void
  onOpenLab: () => void
  recording: boolean
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-10 text-center animate-fade-up md:py-16">
      <div className="relative mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border bg-muted/40 shadow-sm">
        <AudioLines className="h-6 w-6" />
        <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-30" />
          <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-background bg-emerald-500" />
        </span>
      </div>

      <h2 className="balance text-2xl font-semibold tracking-tight md:text-[28px]">
        Talk to your assistant
      </h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        Press the mic and speak, or type below. Your voice is transcribed on this
        device; only the conversation goes to the cloud.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button
          type="button"
          onClick={onRecord}
          disabled={recording}
          className="gap-2 rounded-full px-4"
        >
          <Mic className="h-4 w-4" />
          Record a message
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onOpenLab}
          className="gap-2 rounded-full px-4"
        >
          <FlaskConical className="h-4 w-4" />
          Open Model Lab
        </Button>
      </div>

      <div className="mt-8 flex max-w-lg flex-wrap justify-center gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSuggestion(suggestion)}
            className="group flex items-center gap-2 rounded-full border bg-background px-3.5 py-2 text-left text-xs text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 opacity-60" />
            {suggestion}
          </button>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-2 text-[11px] text-muted-foreground">
        <Badge variant="outline" className="gap-1.5 bg-background/60 py-1">
          <Ear className="h-3 w-3" />
          {sttLabel}
        </Badge>
        <ArrowRight className="h-3 w-3 text-border" />
        <Badge variant="outline" className="gap-1.5 bg-background/60 py-1">
          <AudioLines className="h-3 w-3" />
          {ttsLabel}
        </Badge>
        <button
          type="button"
          onClick={onOpenLab}
          className="ml-1 text-[11px] underline decoration-border underline-offset-4 transition-colors hover:text-foreground"
        >
          change
        </button>
      </div>
    </div>
  )
}

function truncate(value: string, length: number) {
  if (value.length <= length) return value
  return `${value.slice(0, length).trimEnd()}…`
}
