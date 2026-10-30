import type {
  ModelsResponse,
  STTModel,
  TTSEngine,
  TTSSelection,
  TTSVoice,
} from "@/lib/types"

export function getSttModel(
  models: ModelsResponse | null,
  id: string,
): STTModel | undefined {
  return models?.stt.find((model) => model.id === id)
}

export function getTtsEngine(
  models: ModelsResponse | null,
  id: string,
): TTSEngine | undefined {
  return models?.tts.find((engine) => engine.id === id)
}

export function getTtsVoice(
  models: ModelsResponse | null,
  engineId: string,
  voiceId: string,
): TTSVoice | undefined {
  return getTtsEngine(models, engineId)?.voices.find(
    (voice) => voice.id === voiceId,
  )
}

export function ttsValue(selection: TTSSelection): string {
  return `${selection.engine}:${selection.voice}`
}

export function parseTtsValue(value: string): TTSSelection {
  const [engine, ...rest] = value.split(":")
  return { engine, voice: rest.join(":") }
}

export function engineShortLabel(engineId: string): string {
  if (engineId === "kokoro") return "Kokoro"
  if (engineId === "supertonic") return "Supertonic"
  if (engineId === "piper") return "Piper"
  return engineId
}

export function ttsSelectionLabel(
  models: ModelsResponse | null,
  selection: TTSSelection,
): string {
  const engine = getTtsEngine(models, selection.engine)
  const voice = getTtsVoice(models, selection.engine, selection.voice)
  const engineLabel = engine ? engineShortLabel(engine.id) : selection.engine
  return `${engineLabel} · ${voice?.label ?? selection.voice}`
}

export function isSttLoaded(
  models: ModelsResponse | null,
  sttId: string,
): boolean {
  return Boolean(getSttModel(models, sttId)?.loaded)
}

export function isTtsLoaded(
  models: ModelsResponse | null,
  selection: TTSSelection,
): boolean {
  const engine = getTtsEngine(models, selection.engine)
  const voice = getTtsVoice(models, selection.engine, selection.voice)
  return Boolean(engine?.loaded && voice?.loaded)
}

export function defaultVoiceForEngine(
  models: ModelsResponse | null,
  engineId: string,
): string {
  return getTtsEngine(models, engineId)?.voices[0]?.id ?? ""
}

export function chooseValidTts(
  models: ModelsResponse,
  requested: Partial<TTSSelection> | undefined,
): TTSSelection {
  const engine =
    models.tts.find((item) => item.id === requested?.engine) ?? models.tts[0]
  if (!engine) return { engine: "kokoro", voice: "af_heart" }
  const voice =
    engine.voices.find((item) => item.id === requested?.voice) ??
    engine.voices[0]
  return { engine: engine.id, voice: voice?.id ?? "" }
}
