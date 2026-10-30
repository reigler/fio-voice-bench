import { useEffect, useState } from "react"
import { Eye, EyeOff, KeyRound, RotateCcw } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import type { ConfigResponse, Settings } from "@/lib/types"

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: Settings
  defaults: ConfigResponse
  onSave: (settings: Settings) => void
}

export function SettingsDialog({
  open,
  onOpenChange,
  settings,
  defaults,
  onSave,
}: SettingsDialogProps) {
  const [draft, setDraft] = useState<Settings>(settings)
  const [showKey, setShowKey] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setDraft(settings)
      setShowKey(false)
      setError(null)
    }
  }, [open, settings])

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setError(null)
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const baseUrl = draft.baseUrl.trim()
    const model = draft.model.trim()
    if (!baseUrl.startsWith("http://") && !baseUrl.startsWith("https://")) {
      setError("Base URL must start with http:// or https://.")
      return
    }
    if (!model) {
      setError("Enter a model name.")
      return
    }
    onSave({
      ...draft,
      apiKey: draft.apiKey.trim(),
      baseUrl,
      model,
      systemPrompt: draft.systemPrompt.trim(),
    })
    onOpenChange(false)
    toast.success("Settings saved")
  }

  const reset = () => {
    setDraft({
      apiKey: draft.apiKey,
      baseUrl: defaults.base_url,
      model: defaults.model,
      systemPrompt: defaults.system_prompt,
      autoPlay: true,
    })
    setError(null)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Point the app at any OpenAI-compatible model. Speech models are
            local and download on first use.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-6" onSubmit={submit}>
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Connection
              </h3>
            </div>

            <div className="space-y-2">
              <Label htmlFor="api-key">API key</Label>
              <div className="relative">
                <Input
                  id="api-key"
                  type={showKey ? "text" : "password"}
                  value={draft.apiKey}
                  onChange={(event) => update("apiKey", event.target.value)}
                  placeholder={
                    defaults.has_server_key
                      ? "Using DEEPSEEK_API_KEY from the server"
                      : "sk-…"
                  }
                  className="pr-10"
                  autoComplete="off"
                  autoFocus={!defaults.has_server_key}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1 h-7 w-7 text-muted-foreground"
                  onClick={() => setShowKey((current) => !current)}
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? <EyeOff /> : <Eye />}
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Kept in this browser session only. Leave blank to use the
                server&apos;s environment key.
                {defaults.has_server_key ? (
                  <span className="ml-1 font-medium text-foreground">
                    An environment key is configured.
                  </span>
                ) : null}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="base-url">Base URL</Label>
                <Input
                  id="base-url"
                  value={draft.baseUrl}
                  onChange={(event) => update("baseUrl", event.target.value)}
                  placeholder="https://api.deepseek.com"
                  spellCheck={false}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="model">Model</Label>
                <Input
                  id="model"
                  value={draft.model}
                  onChange={(event) => update("model", event.target.value)}
                  placeholder="deepseek-flash"
                  spellCheck={false}
                />
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Works with DeepSeek, OpenAI, OpenRouter, Groq, or a local Ollama
              OpenAI bridge. For OpenAI use{" "}
              <code className="rounded bg-muted px-1 py-0.5">
                https://api.openai.com/v1
              </code>.
            </p>

            <p className="rounded-lg border bg-muted/25 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">OpenCode Go:</span>{" "}
              use{" "}
              <code className="rounded bg-background px-1 py-0.5">
                https://opencode.ai/inference/go/openai/v1
              </code>{" "}
              with a Go model such as{" "}
              <code className="rounded bg-background px-1 py-0.5">
                deepseek-v4.1-flash
              </code>
              . The required{" "}
              <code className="rounded bg-background px-1 py-0.5">
                x-opencode-session
              </code>{" "}
              header is sent automatically.
            </p>
          </section>

          <Separator />

          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Voice behavior
            </h3>

            <div className="space-y-2">
              <Label htmlFor="system-prompt">System prompt</Label>
              <Textarea
                id="system-prompt"
                value={draft.systemPrompt}
                onChange={(event) =>
                  update("systemPrompt", event.target.value)
                }
                rows={5}
                className="resize-y text-[13px] leading-relaxed"
              />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                The default asks for short, conversational replies that sound
                good read aloud.
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/25 px-3 py-2.5">
              <div className="space-y-0.5">
                <Label htmlFor="autoplay" className="text-[13px]">
                  Speak replies automatically
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Play the generated voice as soon as it is ready.
                </p>
              </div>
              <Switch
                id="autoplay"
                checked={draft.autoPlay}
                onCheckedChange={(checked) => update("autoPlay", checked)}
              />
            </div>
          </section>

          {error ? (
            <p className="rounded-lg border border-destructive/20 bg-destructive/[0.06] px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}

          <div className="rounded-lg border bg-muted/20 px-3 py-2">
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Model cache
            </p>
            <p className="mt-1 break-all font-mono text-[10px] leading-relaxed text-muted-foreground">
              {defaults.model_dir}
            </p>
          </div>

          <DialogFooter className="gap-2 border-t pt-4">
            <Button
              type="button"
              variant="ghost"
              className="mr-auto gap-1.5 text-muted-foreground"
              onClick={reset}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
