import { useState } from "react"
import { AlertCircle, AudioLines, Check, Copy } from "lucide-react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { toast } from "sonner"

import { AudioPlayer } from "@/components/audio-player"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { ChatMessage as ChatMessageType } from "@/lib/types"
import { cn } from "@/lib/utils"

interface ChatMessageProps {
  message: ChatMessageType
  autoPlay: boolean
}

export function ChatMessage({ message, autoPlay }: ChatMessageProps) {
  const [copied, setCopied] = useState(false)
  const isUser = message.role === "user"

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      toast.success("Copied to clipboard")
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      toast.error("Could not copy that message")
    }
  }

  if (isUser) {
    return (
      <div className="flex animate-fade-up justify-end">
        <div className="max-w-[86%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-secondary px-4 py-2.5 text-[15px] leading-relaxed text-secondary-foreground">
          {message.content}
        </div>
      </div>
    )
  }

  return (
    <div className="group flex animate-fade-up gap-3">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground">
        <AudioLines className="h-3.5 w-3.5" />
      </div>

      <div className="min-w-0 flex-1">
        {message.pending ? (
          <div
            className="flex h-8 items-center gap-1.5 text-sm text-muted-foreground"
            aria-label="Assistant is thinking"
          >
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:-0.3s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:-0.15s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/70" />
            <span className="ml-1.5 text-xs">Thinking…</span>
          </div>
        ) : message.error ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/[0.06] px-3.5 py-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="leading-relaxed">{message.content}</p>
          </div>
        ) : (
          <div className="prose-chat break-words">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a: ({ ...props }) => (
                  <a {...props} target="_blank" rel="noreferrer" />
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        )}

        {message.audioUrl ? (
          <AudioPlayer
            src={message.audioUrl}
            autoPlay={autoPlay}
            compact
            className="mt-3"
            label="Assistant voice"
          />
        ) : null}

        {!message.pending && !message.error ? (
          <div className="mt-1 flex h-7 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded-md text-muted-foreground"
                  onClick={copy}
                  aria-label="Copy reply"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>Copy</TooltipContent>
            </Tooltip>
          </div>
        ) : null}
      </div>
    </div>
  )
}
