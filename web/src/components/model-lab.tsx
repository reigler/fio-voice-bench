import { useRef, useState } from "react"
import {
  ArrowRight,
  AudioLines,
  Check,
  Copy,
  Ear,
  FlaskConical,
  Gauge,
  Loader2,
  Menu,
  Mic,
  Play,
  Settings2,
  Upload,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { AudioPlayer } from "@/components/audio-player"
import {
  BenchmarkTable,
  DiagnosticsPanel,
  type BenchmarkRow,
} from "@/components/diagnostics"
import { RecordingBar } from "@/components/recording-bar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useRecorder } from "@/hooks/use-recorder"
import { api } from "@/lib/api"
import type {
  Diagnostics,
  ModelsResponse,
  TTSResponse,
  TTSSelection,
} from "@/lib/types"
import {
  defaultVoiceForEngine,
  getSttModel,
  getTtsEngine,
  getTtsVoice,
  isSttLoaded,
  isTtsLoaded,
  ttsSelectionLabel,
} from "@/lib/models"
import { cn } from "@/lib/utils"

interface ModelLabProps {
  models: ModelsResponse
  sttModel: string
  tts: TTSSelection
  onSttChange: (value: string) => void
  onTtsChange: (value: TTSSelection) => void
  onRefreshModels: () => void | Promise<void>
  onOpenSidebar: () => void
  onOpenSettings: () => void
}

const DEFAULT_SAMPLE =
  "Hi, I'm your local voice. This is a quick preview of how I sound. Try switching models to compare."

export function ModelLab({
  models,
  sttModel,
  tts,
  onSttChange,
  onTtsChange,
  onRefreshModels,
  onOpenSidebar,
  onOpenSettings,
}: ModelLabProps) {
  const [sttBusy, setSttBusy] = useState(false)
  const [sttError, setSttError] = useState<string | null>(null)
  const [sttResult, setSttResult] = useState<{
    text: string
    name: string
    metrics?: Diagnostics
  } | null>(null)
  const [sttInput, setSttInput] = useState<{
    blob: Blob
    name: string
  } | null>(null)
  const [sttAudio, setSttAudio] = useState<TTSResponse | null>(null)
  const [speakBusy, setSpeakBusy] = useState(false)
  const [ttsBusy, setTtsBusy] = useState(false)
  const [ttsError, setTtsError] = useState<string | null>(null)
  const [ttsResult, setTtsResult] = useState<TTSResponse | null>(null)
  const [benchBusy, setBenchBusy] = useState<"stt" | "tts" | null>(null)
  const [benchStatus, setBenchStatus] = useState<string | null>(null)
  const [sttBench, setSttBench] = useState<BenchmarkRow[]>([])
  const [ttsBench, setTtsBench] = useState<BenchmarkRow[]>([])
  const [sample, setSample] = useState(DEFAULT_SAMPLE)
  const [dragging, setDragging] = useState(false)
  const [copied, setCopied] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const stt = getSttModel(models, sttModel)
  const engine = getTtsEngine(models, tts.engine)
  const voice = getTtsVoice(models, tts.engine, tts.voice)
  const sttLabel = stt?.label ?? sttModel
  const ttsLabel = ttsSelectionLabel(models, tts)
  const sttReady = isSttLoaded(models, sttModel)
  const ttsReady = isTtsLoaded(models, tts)

  const transcribeAudio = async (blob: Blob, name: string) => {
    if (sttBusy) return
    setSttInput({ blob, name })
    setSttBusy(true)
    setSttError(null)
    setSttResult(null)
    setSttAudio(null)
    try {
      const result = await api.stt(blob, sttModel)
      setSttResult({
        text: result.text,
        name,
        metrics: result.metrics,
      })
      if (!result.text.trim()) {
        setSttError(
          "No speech detected. Try a longer phrase or a clearer recording.",
        )
      }
      void onRefreshModels()
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Transcription failed."
      setSttError(message)
      toast.error(message)
    } finally {
      setSttBusy(false)
    }
  }

  const recorder = useRecorder({
    maxSeconds: 60,
    onMaxDuration: (blob) => {
      void transcribeAudio(blob, "Recording")
    },
  })

  const startRecording = async () => {
    if (sttBusy) return
    try {
      await recorder.start()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not start recording.",
      )
    }
  }

  const stopRecording = async () => {
    const blob = await recorder.stop()
    if (blob) await transcribeAudio(blob, "Recording")
  }

  const handleFile = (file: File | undefined) => {
    if (!file) return
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Audio is too large. Keep it under 25 MB.")
      return
    }
    void transcribeAudio(file, file.name)
  }

  const changeStt = (value: string) => {
    onSttChange(value)
    setSttResult(null)
    setSttAudio(null)
    setSttError(null)
  }

  const changeTts = (next: TTSSelection) => {
    onTtsChange(next)
    setTtsResult(null)
    setSttAudio(null)
    setSttError(null)
    setTtsError(null)
  }

  const speakTranscript = async () => {
    if (!sttResult?.text.trim() || speakBusy) return
    setSpeakBusy(true)
    setSttError(null)
    try {
      const result = await api.tts(sttResult.text, tts.engine, tts.voice)
      setSttAudio(result)
      void onRefreshModels()
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not generate voice."
      setSttError(message)
      toast.error(message)
    } finally {
      setSpeakBusy(false)
    }
  }

  const previewVoice = async () => {
    if (!sample.trim() || ttsBusy) return
    setTtsBusy(true)
    setTtsError(null)
    try {
      const result = await api.tts(sample, tts.engine, tts.voice)
      setTtsResult(result)
      void onRefreshModels()
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not generate voice."
      setTtsError(message)
      toast.error(message)
    } finally {
      setTtsBusy(false)
    }
  }

  const copyTranscript = async () => {
    if (!sttResult?.text) return
    try {
      await navigator.clipboard.writeText(sttResult.text)
      setCopied(true)
      toast.success("Transcript copied")
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      toast.error("Could not copy the transcript")
    }
  }

  const runSttBenchmark = async () => {
    if (!sttInput || benchBusy) return
    const candidates = models.stt.filter((model) => model.cached)
    if (candidates.length === 0) {
      toast.error("No cached STT models to benchmark yet.")
      return
    }

    setBenchBusy("stt")
    setSttBench([])
    try {
      for (let index = 0; index < candidates.length; index += 1) {
        const model = candidates[index]
        setBenchStatus(
          `Benchmarking ${index + 1}/${candidates.length}: ${model.label}…`,
        )
        try {
          const result = await api.stt(sttInput.blob, model.id)
          setSttBench((current) => [
            ...current,
            {
              id: model.id,
              label: model.label,
              detail: `${model.size} · ${model.description}`,
              metrics: result.metrics,
              text: result.text,
            },
          ])
        } catch (error) {
          setSttBench((current) => [
            ...current,
            {
              id: model.id,
              label: model.label,
              detail: model.size,
              error: error instanceof Error ? error.message : "Failed",
            },
          ])
        }
      }
      void onRefreshModels()
    } finally {
      setBenchBusy(null)
      setBenchStatus(null)
    }
  }

  const runTtsBenchmark = async () => {
    if (!sample.trim() || benchBusy) return
    const candidates: Array<{
      engine: (typeof models.tts)[number]
      voice: (typeof models.tts)[number]["voices"][number]
    }> = []

    for (const item of models.tts) {
      if (!item.cached) continue
      const preferred =
        item.id === tts.engine
          ? item.voices.find(
              (candidate) =>
                candidate.id === tts.voice && candidate.cached,
            )
          : undefined
      const chosen = preferred ?? item.voices.find((candidate) => candidate.cached)
      if (chosen) candidates.push({ engine: item, voice: chosen })
    }

    if (candidates.length === 0) {
      toast.error("No cached TTS voices to benchmark yet.")
      return
    }

    setBenchBusy("tts")
    setTtsBench([])
    try {
      for (let index = 0; index < candidates.length; index += 1) {
        const { engine: candidateEngine, voice: candidateVoice } =
          candidates[index]
        setBenchStatus(
          `Benchmarking ${index + 1}/${candidates.length}: ${candidateEngine.label} · ${candidateVoice.label}…`,
        )
        try {
          const result = await api.tts(
            sample,
            candidateEngine.id,
            candidateVoice.id,
          )
          setTtsBench((current) => [
            ...current,
            {
              id: `${candidateEngine.id}:${candidateVoice.id}`,
              label: `${candidateEngine.label} · ${candidateVoice.label}`,
              detail: candidateEngine.description,
              metrics: result.metrics,
              url: result.url,
            },
          ])
        } catch (error) {
          setTtsBench((current) => [
            ...current,
            {
              id: `${candidateEngine.id}:${candidateVoice.id}`,
              label: `${candidateEngine.label} · ${candidateVoice.label}`,
              error: error instanceof Error ? error.message : "Failed",
            },
          ])
        }
      }
      void onRefreshModels()
    } finally {
      setBenchBusy(null)
      setBenchStatus(null)
    }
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
              Model Lab
            </h1>
            <p className="truncate text-[11px] leading-tight text-muted-foreground">
              Audition ears and voices
            </p>
          </div>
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
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-slim">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-muted-foreground" />
                <h1 className="text-xl font-semibold tracking-tight">
                  Model Lab
                </h1>
              </div>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">
                Switch what hears you and what speaks back. Test each one, then
                use the same setup in Chat.
              </p>
            </div>
            <Badge variant="muted" className="w-fit gap-1.5 py-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Changes apply to Chat
            </Badge>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border bg-muted/25 px-3.5 py-2.5">
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Active
            </span>
            <Badge variant="outline" className="gap-1.5 bg-background py-1">
              <Ear className="h-3 w-3" />
              {sttLabel}
            </Badge>
            <ArrowRight className="h-3 w-3 text-border" />
            <Badge variant="outline" className="gap-1.5 bg-background py-1">
              <AudioLines className="h-3 w-3" />
              {ttsLabel}
            </Badge>
            <span className="ml-auto hidden text-[11px] text-muted-foreground sm:block">
              Cached models skip the download
            </span>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader className="pb-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border bg-muted/30">
                      <Ear className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle className="text-[15px]">Speech to text</CardTitle>
                      <CardDescription className="text-xs">
                        Choose what hears you.
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant="muted">Local</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Model</Label>
                    <ModelStatus
                      loaded={Boolean(stt?.loaded)}
                      cached={Boolean(stt?.cached)}
                      size={stt?.size}
                    />
                  </div>
                  <Select value={sttModel} onValueChange={changeStt}>
                    <SelectTrigger className="h-10 w-full rounded-lg">
                      <SelectValue>{stt?.label ?? "Select model"}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {models.stt.map((model) => (
                        <SelectItem
                          key={model.id}
                          value={model.id}
                          textValue={model.label}
                        >
                          <div className="flex flex-col py-0.5">
                            <span>{model.label}</span>
                            <span className="text-[11px] text-muted-foreground">
                              {model.description} · {model.size}
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {stt?.description} {stt ? `· ${stt.size}` : null}
                  </p>
                </div>

                <div className="border-t pt-4">
                  {recorder.isRecording ? (
                    <div className="rounded-xl border border-destructive/25 bg-destructive/[0.04]">
                      <RecordingBar
                        seconds={recorder.seconds}
                        onStop={stopRecording}
                        onCancel={recorder.cancel}
                        stopping={recorder.phase === "stopping"}
                      />
                    </div>
                  ) : sttBusy ? (
                    <div className="flex min-h-[132px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-center">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                      <p className="text-sm font-medium">
                        {sttReady ? "Transcribing…" : "Loading the speech model…"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {sttReady
                          ? "Running Moonshine locally on CPU."
                          : "First use downloads the model. This can take a minute."}
                      </p>
                    </div>
                  ) : sttResult ? (
                    <div className="space-y-3">
                      <div className="rounded-xl border bg-muted/20 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Transcript
                          </span>
                          <span className="max-w-[55%] truncate text-[10px] text-muted-foreground">
                            {sttResult.name} · {sttLabel}
                          </span>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                          {sttResult.text || "No speech detected."}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                          onClick={copyTranscript}
                          disabled={!sttResult.text}
                        >
                          {copied ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          Copy
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="gap-1.5"
                          onClick={speakTranscript}
                          disabled={!sttResult.text || speakBusy}
                        >
                          {speakBusy ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <AudioLines />
                          )}
                          {speakBusy
                            ? ttsReady
                              ? "Speaking…"
                              : "Loading voice…"
                            : `Speak with ${voice?.label ?? "voice"}`}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 text-muted-foreground"
                          onClick={() => {
                            setSttResult(null)
                            setSttAudio(null)
                            setSttError(null)
                          }}
                        >
                          <X className="h-3.5 w-3.5" />
                          Clear
                        </Button>
                      </div>
                      {sttAudio ? (
                        <AudioPlayer
                          src={sttAudio.url}
                          autoPlay
                          label={`${engine?.label ?? tts.engine} · ${
                            voice?.label ?? tts.voice
                          }`}
                        />
                      ) : null}
                      <DiagnosticsPanel
                        metrics={sttResult.metrics}
                        kind="stt"
                      />
                      {sttAudio ? (
                        <DiagnosticsPanel
                          metrics={sttAudio.metrics}
                          kind="tts"
                        />
                      ) : null}
                    </div>
                  ) : (
                    <div
                      className={cn(
                        "flex min-h-[132px] flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition-colors",
                        dragging && "border-foreground/30 bg-muted/30",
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
                        handleFile(event.dataTransfer.files?.[0])
                      }}
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
                        <Mic className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <p className="mt-2 text-sm font-medium">
                        Record a phrase or drop audio
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        WAV, MP3, M4A or WebM · up to 25 MB
                      </p>
                      <div className="mt-3 flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          className="gap-1.5 rounded-full"
                          onClick={startRecording}
                        >
                          <Mic className="h-3.5 w-3.5" />
                          Record
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="gap-1.5 rounded-full"
                          onClick={() => fileRef.current?.click()}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Upload
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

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

                {sttError ? (
                  <p className="rounded-lg border border-destructive/20 bg-destructive/[0.06] px-3 py-2 text-xs text-destructive">
                    {sttError}
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border bg-muted/30">
                      <AudioLines className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle className="text-[15px]">Text to speech</CardTitle>
                      <CardDescription className="text-xs">
                        Choose what speaks back.
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant="muted">Local</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Engine</Label>
                    <Select
                      value={tts.engine}
                      onValueChange={(value) =>
                        changeTts({
                          engine: value,
                          voice: defaultVoiceForEngine(models, value),
                        })
                      }
                    >
                      <SelectTrigger className="h-10 w-full rounded-lg">
                        <SelectValue>
                          {engine?.label ?? "Select engine"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {models.tts.map((item) => (
                          <SelectItem
                            key={item.id}
                            value={item.id}
                            textValue={item.label}
                          >
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Voice</Label>
                    <Select
                      value={tts.voice}
                      onValueChange={(value) =>
                        changeTts({ ...tts, voice: value })
                      }
                    >
                      <SelectTrigger className="h-10 w-full rounded-lg">
                        <SelectValue>
                          {voice?.label ?? "Select voice"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {engine?.voices.map((item) => (
                          <SelectItem
                            key={item.id}
                            value={item.id}
                            textValue={item.label}
                          >
                            <div className="flex flex-col py-0.5">
                              <span>{item.label}</span>
                              <span className="text-[11px] text-muted-foreground">
                                {item.description}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 text-[11px] leading-relaxed text-muted-foreground">
                    {engine?.description}
                  </p>
                  <ModelStatus
                    loaded={Boolean(engine?.loaded && voice?.loaded)}
                    cached={Boolean(engine?.cached && voice?.cached)}
                    size={engine?.size}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="sample-text">Sample text</Label>
                  <Textarea
                    id="sample-text"
                    value={sample}
                    onChange={(event) => setSample(event.target.value)}
                    rows={3}
                    className="resize-none text-sm leading-relaxed"
                  />
                </div>

                <Button
                  type="button"
                  className="w-full gap-2 rounded-lg"
                  onClick={previewVoice}
                  disabled={!sample.trim() || ttsBusy}
                >
                  {ttsBusy ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Play className="fill-current" />
                  )}
                  {ttsBusy
                    ? ttsReady
                      ? "Generating voice…"
                      : "Loading the voice model…"
                    : "Generate preview"}
                </Button>

                {ttsResult ? (
                  <AudioPlayer
                    src={ttsResult.url}
                    autoPlay
                    label={`${engine?.label ?? tts.engine} · ${
                      voice?.label ?? tts.voice
                    }`}
                  />
                ) : null}
                {ttsResult ? (
                  <DiagnosticsPanel metrics={ttsResult.metrics} kind="tts" />
                ) : null}

                {ttsError ? (
                  <p className="rounded-lg border border-destructive/20 bg-destructive/[0.06] px-3 py-2 text-xs text-destructive">
                    {ttsError}
                  </p>
                ) : null}

                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {tts.engine === "supertonic"
                    ? "Supertonic downloads once for all 10 voices (~385 MB)."
                    : tts.engine === "piper"
                      ? "Each Piper voice is a separate ~60 MB download."
                      : "Kokoro downloads once for all voices (~340 MB)."}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card id="benchmark-card" className="mt-4">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border bg-muted/30">
                  <Gauge className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-[15px]">Benchmark</CardTitle>
                  <CardDescription className="text-xs">
                    Compare cached models on the same input.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5"
                  onClick={runSttBenchmark}
                  disabled={!sttInput || Boolean(benchBusy)}
                  title={
                    sttInput
                      ? "Run every cached STT model on the last input"
                      : "Record or upload a phrase in the speech card first"
                  }
                >
                  {benchBusy === "stt" ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Ear className="h-3.5 w-3.5" />
                  )}
                  Benchmark cached STT
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={runTtsBenchmark}
                  disabled={!sample.trim() || Boolean(benchBusy)}
                >
                  {benchBusy === "tts" ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <AudioLines className="h-3.5 w-3.5" />
                  )}
                  Benchmark cached TTS
                </Button>
              </div>

              {benchStatus ? (
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {benchStatus}
                </div>
              ) : (
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  STT uses the last recorded/uploaded audio. TTS uses the sample
                  text above. Each row is a full load + inference run; only
                  cached models are included.
                </p>
              )}

              {sttBench.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    STT results
                  </p>
                  <BenchmarkTable kind="stt" rows={sttBench} />
                </div>
              ) : null}

              {ttsBench.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    TTS results
                  </p>
                  <BenchmarkTable kind="tts" rows={ttsBench} />
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl border bg-muted/20 px-3.5 py-3 text-[11px] leading-relaxed text-muted-foreground">
            <AudioLines className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              <span className="font-medium text-foreground">Tip:</span> record a
              phrase in the speech card, then use{" "}
              <span className="font-medium text-foreground">Speak with …</span>{" "}
              to hear the exact same words through the selected voice. That is
              the full local speech loop, without the cloud.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function ModelStatus({
  loaded,
  cached,
  size,
}: {
  loaded: boolean
  cached: boolean
  size?: string
}) {
  const title = loaded
    ? "Loaded in memory"
    : cached
      ? "Cached on disk; loads on first use"
      : "Downloads on first use"
  const label = loaded
    ? "Loaded"
    : cached
      ? "Cached"
      : size
        ? `Download ${size}`
        : "Downloads on use"
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 text-[10px] text-muted-foreground"
      title={title}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          loaded
            ? "bg-emerald-500"
            : cached
              ? "bg-emerald-500/45"
              : "bg-border",
        )}
      />
      {label}
    </span>
  )
}
