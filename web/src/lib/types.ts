export type View = "chat" | "lab"

export type ChatRole = "user" | "assistant"

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  audioUrl?: string
  error?: boolean
  pending?: boolean
}

export interface Settings {
  apiKey: string
  baseUrl: string
  model: string
  systemPrompt: string
  autoPlay: boolean
}

export interface STTModel {
  id: string
  label: string
  description: string
  size: string
  loaded: boolean
  cached: boolean
}

export interface TTSVoice {
  id: string
  label: string
  description: string
  loaded: boolean
  cached: boolean
}

export interface TTSEngine {
  id: string
  label: string
  description: string
  size: string
  loaded: boolean
  cached: boolean
  loaded_voice?: string | null
  voices: TTSVoice[]
}

export interface ModelsResponse {
  stt: STTModel[]
  tts: TTSEngine[]
  defaults: {
    stt: string
    tts_engine: string
    tts_voice: string
  }
  model_dir: string
}

export interface ConfigResponse {
  base_url: string
  model: string
  system_prompt: string
  has_server_key: boolean
  stt_model: string
  tts_engine: string
  tts_voice: string
  model_dir: string
  max_recording_seconds: number
}

export interface TTSSelection {
  engine: string
  voice: string
}

export interface Diagnostics {
  backend?: string
  engine?: string
  voice?: string
  load_seconds?: number
  infer_seconds?: number
  synth_seconds?: number
  audio_seconds?: number
  wall_seconds?: number
  rtf?: number
  realtime_factor?: number
  peak_rss_mb?: number
  rss_delta_mb?: number
  cpu_percent?: number
  model_size_mb?: number
  sample_rate?: number
  language?: string
  language_probability?: number | null
  [key: string]: unknown
}

export interface ChatResponse {
  reply: string
  model: string
}

export interface TTSResponse {
  url: string
  duration: number
  engine: string
  voice: string
  spoken_text: string
  metrics?: Diagnostics
}

export interface STTResponse {
  text: string
  model: string
  metrics?: Diagnostics
}
