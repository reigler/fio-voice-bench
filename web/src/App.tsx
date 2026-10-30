import { useCallback, useEffect, useRef, useState } from "react"
import {
  AlertTriangle,
  AudioLines,
  Loader2,
  RefreshCw,
} from "lucide-react"
import { toast } from "sonner"

import { ChatView } from "@/components/chat-view"
import { ModelLab } from "@/components/model-lab"
import { SettingsDialog } from "@/components/settings-dialog"
import { Sidebar } from "@/components/sidebar"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useTheme } from "@/hooks/use-theme"
import { api, ApiError } from "@/lib/api"
import {
  chooseValidTts,
  getSttModel,
  getTtsEngine,
  getTtsVoice,
  ttsSelectionLabel,
} from "@/lib/models"
import {
  API_KEY,
  MODELS_KEY,
  SETTINGS_KEY,
  readJson,
  readSession,
  writeJson,
  writeSession,
} from "@/lib/storage"
import type {
  ChatMessage,
  ConfigResponse,
  ModelsResponse,
  Settings,
  TTSSelection,
  View,
} from "@/lib/types"
import { cn } from "@/lib/utils"

export default function App() {
  const { theme, toggleTheme } = useTheme()

  const [config, setConfig] = useState<ConfigResponse | null>(null)
  const [models, setModels] = useState<ModelsResponse | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [sttModel, setSttModel] = useState("")
  const [tts, setTts] = useState<TTSSelection>({
    engine: "kokoro",
    voice: "af_heart",
  })

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [sessionId, setSessionId] = useState(() => newSessionId())
  const [view, setView] = useState<View>("chat")
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [bootKey, setBootKey] = useState(0)

  const busyRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    Promise.all([api.config(), api.models()])
      .then(([cfg, mdl]) => {
        if (cancelled) return
        setConfig(cfg)
        setModels(mdl)

        const stored = readJson<Partial<Settings>>(SETTINGS_KEY, {})
        const storedBaseUrl = stored.baseUrl || cfg.base_url
        let storedModel = stored.model || cfg.model
        // The old Go alias is not routable anymore; use the current model id.
        if (
          /opencode\.ai/i.test(storedBaseUrl) &&
          storedModel === "deepseek-v4-flash"
        ) {
          storedModel = "deepseek-v4.1-flash"
        }
        const initialSettings: Settings = {
          apiKey: readSession(API_KEY),
          baseUrl: storedBaseUrl,
          model: storedModel,
          systemPrompt: stored.systemPrompt || cfg.system_prompt,
          autoPlay: stored.autoPlay ?? true,
        }
        setSettings(initialSettings)

        const storedModels = readJson<{
          stt?: string
          engine?: string
          voice?: string
        }>(MODELS_KEY, {})

        const validStt =
          mdl.stt.find((model) => model.id === storedModels.stt)?.id ??
          mdl.stt.find((model) => model.id === cfg.stt_model)?.id ??
          mdl.stt[0]?.id ??
          ""
        setSttModel(validStt)

        setTts(
          chooseValidTts(mdl, {
            engine: storedModels.engine ?? cfg.tts_engine,
            voice: storedModels.voice ?? cfg.tts_voice,
          }),
        )
        setLoading(false)
      })
      .catch((error) => {
        if (cancelled) return
        setLoadError(
          error instanceof Error ? error.message : "Could not reach the server.",
        )
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [bootKey])

  useEffect(() => {
    if (!settings) return
    writeJson(SETTINGS_KEY, {
      baseUrl: settings.baseUrl,
      model: settings.model,
      systemPrompt: settings.systemPrompt,
      autoPlay: settings.autoPlay,
    })
    writeSession(API_KEY, settings.apiKey)
  }, [settings])

  useEffect(() => {
    if (!sttModel) return
    writeJson(MODELS_KEY, {
      stt: sttModel,
      engine: tts.engine,
      voice: tts.voice,
    })
  }, [sttModel, tts])

  const refreshModels = useCallback(async () => {
    try {
      const next = await api.models()
      setModels(next)
      setSttModel((current) =>
        next.stt.some((model) => model.id === current)
          ? current
          : next.stt[0]?.id ?? "",
      )
      setTts((current) => chooseValidTts(next, current))
    } catch {
      // A failed status refresh should not interrupt a working conversation.
    }
  }, [])

  const sttLabel = models
    ? getSttModel(models, sttModel)?.label ?? sttModel
    : sttModel
  const ttsLabel = models ? ttsSelectionLabel(models, tts) : tts.voice

  const changeStt = (value: string) => {
    setSttModel(value)
  }

  const changeTts = (value: TTSSelection) => {
    if (!models) {
      setTts(value)
      return
    }
    setTts(chooseValidTts(models, value))
  }

  const navigate = useCallback((next: View) => {
    setView(next)
    setMobileOpen(false)
  }, [])

  const newChat = () => {
    if (busyRef.current) {
      toast.error("Wait for the current reply to finish.")
      return
    }
    setMessages([])
    setSessionId(newSessionId())
    setView("chat")
    setMobileOpen(false)
  }

  const ensureApiKey = useCallback(() => {
    if (!settings) return false
    if (settings.apiKey.trim() || config?.has_server_key) return true
    setSettingsOpen(true)
    toast.error("Add an API key to talk to the cloud model.")
    return false
  }, [config?.has_server_key, settings])

  const sendMessage = useCallback(
    (rawText: string): boolean => {
      if (!settings || !models) return false
      const text = rawText.trim()
      if (!text) return false

      if (busyRef.current) {
        toast.error("Wait for the current reply to finish.")
        return false
      }
      if (!ensureApiKey()) return false

      busyRef.current = true
      setBusy(true)

      const history = messages
        .filter(
          (message) =>
            !message.pending && !message.error && message.content.trim(),
        )
        .map((message) => ({
          role: message.role,
          content: message.content,
        }))

      const userId = newId()
      const assistantId = newId()

      setMessages((current) => [
        ...current,
        { id: userId, role: "user", content: text },
        {
          id: assistantId,
          role: "assistant",
          content: "",
          pending: true,
        },
      ])

      setStatus("Thinking…")

      void (async () => {
        try {
          const chat = await api.chat({
            message: text,
            history,
            api_key: settings.apiKey.trim() || undefined,
            base_url: settings.baseUrl,
            model: settings.model,
            system_prompt: settings.systemPrompt,
            session_id: sessionId,
          })

          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    content: chat.reply,
                    pending: false,
                  }
                : message,
            ),
          )

          const engine = getTtsEngine(models, tts.engine)
          const voice = getTtsVoice(models, tts.engine, tts.voice)
          const ready = Boolean(engine?.loaded && voice?.loaded)
          const cached = Boolean(engine?.cached && voice?.cached)
          setStatus(
            ready
              ? "Generating voice…"
              : cached
                ? "Loading the voice model…"
                : "Generating voice · first use downloads the model…",
          )

          try {
            const audio = await api.tts(chat.reply, tts.engine, tts.voice)
            setMessages((current) =>
              current.map((message) =>
                message.id === assistantId
                  ? { ...message, audioUrl: audio.url }
                  : message,
              ),
            )
            void refreshModels()
          } catch (error) {
            toast.error(
              error instanceof Error
                ? error.message
                : "The reply is ready, but voice generation failed.",
            )
          }
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "The request failed."
          setMessages((current) =>
            current.map((item) =>
              item.id === assistantId
                ? {
                    ...item,
                    content: message,
                    pending: false,
                    error: true,
                  }
                : item,
            ),
          )
          if (
            error instanceof ApiError &&
            error.status === 400 &&
            /api key/i.test(message)
          ) {
            setSettingsOpen(true)
          }
          toast.error(message)
        } finally {
          busyRef.current = false
          setBusy(false)
          setStatus(null)
        }
      })()

      return true
    },
    [ensureApiKey, messages, models, refreshModels, sessionId, settings, tts],
  )

  const handleAudio = useCallback(
    async (blob: Blob) => {
      if (!settings || !models) return
      if (busyRef.current) {
        toast.error("Wait for the current reply to finish.")
        return
      }

      busyRef.current = true
      setBusy(true)

      const selectedStt = getSttModel(models, sttModel)
      const ready = Boolean(selectedStt?.loaded)
      const cached = Boolean(selectedStt?.cached)
      setStatus(
        ready || cached
          ? `Transcribing with ${sttLabel}…`
          : `Transcribing · first use downloads ${sttLabel}…`,
      )

      let handedOff = false

      try {
        const result = await api.stt(blob, sttModel)
        const text = result.text.trim()
        if (!text) {
          toast.error(
            "I couldn't hear any speech. Try again a little closer to the mic.",
          )
          return
        }

        busyRef.current = false
        setBusy(false)
        setStatus(null)

        if (!settings.apiKey.trim() && !config?.has_server_key) {
          const userId = newId()
          const assistantId = newId()
          setMessages((current) => [
            ...current,
            { id: userId, role: "user", content: text },
            {
              id: assistantId,
              role: "assistant",
              content:
                "Add your API key in Settings, then send this transcript again.",
              error: true,
            },
          ])
          setSettingsOpen(true)
          toast.error(
            "Add an API key to get a reply. Your transcript is in the chat.",
          )
          return
        }

        handedOff = sendMessage(text)
        if (!handedOff) {
          toast.error("Could not send the transcript. Try again.")
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Transcription failed."
        toast.error(message)
      } finally {
        if (!handedOff && busyRef.current) {
          busyRef.current = false
          setBusy(false)
          setStatus(null)
        }
      }
    },
    [
      config?.has_server_key,
      models,
      sendMessage,
      settings,
      sttLabel,
      sttModel,
    ],
  )

  const saveSettings = (next: Settings) => {
    setSettings(next)
  }

  if (loading) {
    return <BootScreen />
  }

  if (loadError || !config || !models || !settings) {
    return (
      <ErrorScreen
        message={
          loadError ??
          "The backend did not return the configuration. Make sure the Python server is running."
        }
        onRetry={() => setBootKey((current) => current + 1)}
      />
    )
  }

  return (
    <TooltipProvider delayDuration={250}>
      <div className="flex h-dvh w-full overflow-hidden bg-background">
        <aside className="hidden w-[264px] shrink-0 border-r border-sidebar-border md:block">
          <Sidebar
            view={view}
            onNavigate={navigate}
            onNewChat={newChat}
            onOpenSettings={() => setSettingsOpen(true)}
            theme={theme}
            onToggleTheme={toggleTheme}
            sttLabel={sttLabel}
            ttsLabel={ttsLabel}
          />
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-[280px] p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation</SheetTitle>
            </SheetHeader>
            <Sidebar
              view={view}
              onNavigate={navigate}
              onNewChat={newChat}
              onOpenSettings={() => {
                setMobileOpen(false)
                setSettingsOpen(true)
              }}
              theme={theme}
              onToggleTheme={toggleTheme}
              sttLabel={sttLabel}
              ttsLabel={ttsLabel}
            />
          </SheetContent>
        </Sheet>

        <main className="flex min-w-0 flex-1 flex-col">
          {view === "chat" ? (
            <ChatView
              models={models}
              messages={messages}
              settings={settings}
              sttModel={sttModel}
              tts={tts}
              busy={busy}
              status={status}
              onSttChange={changeStt}
              onTtsChange={changeTts}
              onSend={sendMessage}
              onAudio={handleAudio}
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenSidebar={() => setMobileOpen(true)}
              onOpenLab={() => navigate("lab")}
            />
          ) : (
            <ModelLab
              models={models}
              sttModel={sttModel}
              tts={tts}
              onSttChange={changeStt}
              onTtsChange={changeTts}
              onRefreshModels={refreshModels}
              onOpenSidebar={() => setMobileOpen(true)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
        </main>

        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          settings={settings}
          defaults={config}
          onSave={saveSettings}
        />

        <Toaster theme={theme} closeButton />
      </div>
    </TooltipProvider>
  )
}

function BootScreen() {
  return (
    <div className="flex h-dvh items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
          <AudioLines className="h-5 w-5" />
        </div>
        <div className="text-center">
          <p className="text-sm font-medium">Starting local speech…</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Checking the backend and model cache.
          </p>
        </div>
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      </div>
    </div>
  )
}

function ErrorScreen({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div className="flex h-dvh items-center justify-center p-6">
      <div
        className={cn(
          "w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-sm",
        )}
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-base font-semibold">Can't reach the backend</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {message}
        </p>
        <div className="mt-5 flex justify-center">
          <Button type="button" className="gap-2" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" />
            Try again
          </Button>
        </div>
        <p className="mt-4 text-[11px] text-muted-foreground/70">
          Start it with <code className="rounded bg-muted px-1">python app.py</code>{" "}
          if it is not running.
        </p>
      </div>
    </div>
  )
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function newSessionId(): string {
  return `ses_${newId()}`
}
