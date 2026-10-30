import type {
  ChatResponse,
  ConfigResponse,
  ModelsResponse,
  STTResponse,
  TTSResponse,
} from "@/lib/types"

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(input, init)
  } catch (error) {
    throw new ApiError(
      "Could not reach the local server. Is it still running?",
      0,
    )
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`
    try {
      const body = (await response.json()) as { detail?: string }
      if (body?.detail) detail = body.detail
    } catch {
      // Keep the generic message when the response is not JSON.
    }
    throw new ApiError(detail, response.status)
  }

  return (await response.json()) as T
}

export interface ChatPayload {
  message: string
  history: Array<{ role: "user" | "assistant"; content: string }>
  api_key?: string
  base_url?: string
  model?: string
  system_prompt?: string
  session_id?: string
}

export const api = {
  config(): Promise<ConfigResponse> {
    return request<ConfigResponse>("/api/config")
  },

  models(): Promise<ModelsResponse> {
    return request<ModelsResponse>("/api/models")
  },

  chat(payload: ChatPayload): Promise<ChatResponse> {
    return request<ChatResponse>("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  },

  tts(text: string, engine: string, voice: string): Promise<TTSResponse> {
    return request<TTSResponse>("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, engine, voice }),
    })
  },

  stt(audio: Blob, model: string): Promise<STTResponse> {
    const form = new FormData()
    const filename =
      audio instanceof File && audio.name ? audio.name : "recording.wav"
    form.append("audio", audio, filename)
    form.append("model", model)
    return request<STTResponse>("/api/stt", {
      method: "POST",
      body: form,
    })
  },
}
