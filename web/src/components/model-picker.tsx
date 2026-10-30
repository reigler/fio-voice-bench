import { useState } from "react"
import { AudioLines, Check, Ear, SlidersHorizontal } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { ModelsResponse, TTSSelection } from "@/lib/types"
import {
  engineShortLabel,
  parseTtsValue,
  ttsValue,
} from "@/lib/models"
import { cn } from "@/lib/utils"

interface SelectProps {
  models: ModelsResponse
  className?: string
}

interface SttSelectProps extends SelectProps {
  value: string
  onChange: (value: string) => void
}

export function SttSelect({ models, value, onChange, className }: SttSelectProps) {
  const selected = models.stt.find((model) => model.id === value)
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label="Speech-to-text model"
        className={cn(
          "h-8 gap-2 rounded-full border-border/70 bg-background px-3 text-xs shadow-none",
          className,
        )}
      >
        <Ear className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <SelectValue>{selected?.label ?? "Select model"}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end" className="w-[300px]">
        <SelectGroup>
          <SelectLabel>Moonshine · local</SelectLabel>
          {models.stt.map((model) => (
            <SelectItem
              key={model.id}
              value={model.id}
              textValue={model.label}
              className="py-2.5"
            >
              <div className="flex w-full items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">{model.label}</div>
                  <div className="truncate text-[11px] font-normal text-muted-foreground">
                    {model.description} · {model.size}
                  </div>
                </div>
                <LoadedDot loaded={model.loaded} cached={model.cached} />
              </div>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

interface TtsSelectProps extends SelectProps {
  value: TTSSelection
  onChange: (value: TTSSelection) => void
}

export function TtsSelect({ models, value, onChange, className }: TtsSelectProps) {
  const selected = models.tts
    .find((engine) => engine.id === value.engine)
    ?.voices.find((voice) => voice.id === value.voice)
  return (
    <Select
      value={ttsValue(value)}
      onValueChange={(next) => onChange(parseTtsValue(next))}
    >
      <SelectTrigger
        aria-label="Text-to-speech model"
        className={cn(
          "h-8 gap-1.5 rounded-full border-border/70 bg-background px-3 text-xs shadow-none",
          className,
        )}
      >
        <AudioLines className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="shrink-0 text-muted-foreground">
          {engineShortLabel(value.engine)}
        </span>
        <span className="text-border">/</span>
        <SelectValue>{selected?.label ?? "Select voice"}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end" className="w-[290px]">
        {models.tts.map((engine, index) => (
          <div key={engine.id}>
            <SelectGroup>
              <SelectLabel>{engine.label}</SelectLabel>
              {engine.voices.map((voice) => (
                <SelectItem
                  key={voice.id}
                  value={`${engine.id}:${voice.id}`}
                  textValue={voice.label}
                  className="py-2"
                >
                  <div className="flex w-full items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{voice.label}</div>
                      <div className="truncate text-[11px] font-normal text-muted-foreground">
                        {voice.description}
                      </div>
                    </div>
                    <LoadedDot loaded={voice.loaded} cached={voice.cached} />
                  </div>
                </SelectItem>
              ))}
            </SelectGroup>
            {index < models.tts.length - 1 ? (
              <SelectSeparator className="my-1" />
            ) : null}
          </div>
        ))}
      </SelectContent>
    </Select>
  )
}

function LoadedDot({ loaded, cached }: { loaded: boolean; cached: boolean }) {
  const title = loaded
    ? "Loaded in memory"
    : cached
      ? "Cached on disk; loads on first use"
      : "Downloads on first use"
  return (
    <span
      className={cn(
        "h-1.5 w-1.5 shrink-0 rounded-full",
        loaded
          ? "bg-emerald-500"
          : cached
            ? "bg-emerald-500/45"
            : "bg-border",
      )}
      title={title}
    />
  )
}

interface ModelPickersProps {
  models: ModelsResponse
  stt: string
  tts: TTSSelection
  onSttChange: (value: string) => void
  onTtsChange: (value: TTSSelection) => void
}

export function ModelPickers({
  models,
  stt,
  tts,
  onSttChange,
  onTtsChange,
}: ModelPickersProps) {
  return (
    <div className="hidden items-center gap-1.5 lg:flex">
      <SttSelect
        models={models}
        value={stt}
        onChange={onSttChange}
        className="w-[190px]"
      />
      <TtsSelect
        models={models}
        value={tts}
        onChange={onTtsChange}
        className="w-[205px]"
      />
    </div>
  )
}

export function MobileModelPicker({
  models,
  stt,
  tts,
  onSttChange,
  onTtsChange,
}: ModelPickersProps) {
  const [open, setOpen] = useState(false)
  const activeEngine = models.tts.find((engine) => engine.id === tts.engine)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 rounded-full px-3 text-xs shadow-none"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Models
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] max-w-sm flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="px-5 pb-3 pt-5">
          <DialogTitle>Models</DialogTitle>
          <DialogDescription>
            Choose what hears you and what speaks back. Your choice follows you
            into Chat.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto scrollbar-slim px-5 pb-4">
          <section>
            <Label>Speech to text</Label>
            <div className="mt-2 space-y-1">
              {models.stt.map((model) => {
                const selected = stt === model.id
                return (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => onSttChange(model.id)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                      selected
                        ? "border-foreground/25 bg-muted/40"
                        : "border-transparent hover:bg-muted/40",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                        selected
                          ? "border-foreground bg-foreground text-background"
                          : "border-border",
                      )}
                    >
                      {selected ? <Check className="h-2.5 w-2.5" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-medium">{model.label}</span>
                        <LoadedDot loaded={model.loaded} cached={model.cached} />
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                        {model.description} · {model.size}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <section>
            <Label>Text to speech</Label>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
              {models.tts.map((engine) => {
                const selected = tts.engine === engine.id
                return (
                  <button
                    key={engine.id}
                    type="button"
                    onClick={() => {
                      if (selected) return
                      onTtsChange({
                        engine: engine.id,
                        voice: engine.voices[0]?.id ?? "",
                      })
                    }}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                      selected
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {engineShortLabel(engine.id)}
                    <LoadedDot loaded={engine.loaded} cached={engine.cached} />
                  </button>
                )
              })}
            </div>

            <div className="mt-2 max-h-[32vh] space-y-0.5 overflow-y-auto scrollbar-slim pr-1">
              {activeEngine?.voices.map((voice) => {
                const selected = tts.voice === voice.id
                return (
                  <button
                    key={voice.id}
                    type="button"
                    onClick={() =>
                      onTtsChange({ engine: tts.engine, voice: voice.id })
                    }
                    className={cn(
                      "flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      selected
                        ? "border-foreground/25 bg-muted/40"
                        : "border-transparent hover:bg-muted/40",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                        selected
                          ? "border-foreground bg-foreground text-background"
                          : "border-border",
                      )}
                    >
                      {selected ? <Check className="h-2.5 w-2.5" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-medium">{voice.label}</span>
                        <LoadedDot loaded={voice.loaded} cached={voice.cached} />
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        {voice.description}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>

        <DialogFooter className="border-t px-5 py-3">
          <Button type="button" className="w-full" onClick={() => setOpen(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
