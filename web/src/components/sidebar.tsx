import {
  ArrowRight,
  AudioLines,
  Ear,
  FlaskConical,
  MessageSquare,
  Moon,
  Plus,
  Settings2,
  Sun,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import type { View } from "@/lib/types"
import type { Theme } from "@/hooks/use-theme"
import { cn } from "@/lib/utils"

interface SidebarProps {
  view: View
  onNavigate: (view: View) => void
  onNewChat: () => void
  onOpenSettings: () => void
  theme: Theme
  onToggleTheme: () => void
  sttLabel: string
  ttsLabel: string
}

export function Sidebar({
  view,
  onNavigate,
  onNewChat,
  onOpenSettings,
  theme,
  onToggleTheme,
  sttLabel,
  ttsLabel,
}: SidebarProps) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar px-3 py-4 text-sidebar-foreground">
      <div className="flex items-center gap-2.5 px-1">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
          <AudioLines className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold tracking-tight">
              Voice Chat
            </span>
            <span className="rounded-full border border-sidebar-border px-1.5 py-px text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
              local
            </span>
          </div>
          <p className="truncate text-[11px] text-muted-foreground">
            speech in, speech out
          </p>
        </div>
      </div>

      <div className="mt-6">
        <Button
          type="button"
          variant="outline"
          className="h-9 w-full justify-start gap-2 rounded-lg border-sidebar-border bg-background/60 px-2.5 text-[13px] shadow-none hover:bg-sidebar-accent"
          onClick={onNewChat}
        >
          <Plus className="h-4 w-4" />
          New chat
        </Button>
      </div>

      <nav className="mt-5 space-y-0.5" aria-label="Main navigation">
        <NavButton
          active={view === "chat"}
          onClick={() => onNavigate("chat")}
          icon={<MessageSquare className="h-4 w-4" />}
          label="Chat"
        />
        <NavButton
          active={view === "lab"}
          onClick={() => onNavigate("lab")}
          icon={<FlaskConical className="h-4 w-4" />}
          label="Model Lab"
          trailing={
            <span className="rounded-full bg-sidebar-accent px-1.5 py-px text-[9px] font-medium text-muted-foreground">
              test
            </span>
          }
        />
      </nav>

      <div className="mt-auto space-y-2 pt-6">
        <div className="rounded-xl border border-sidebar-border bg-background/50 p-2.5">
          <p className="px-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/80">
            Current setup
          </p>
          <div className="mt-2 space-y-1.5">
            <div className="flex items-center gap-2 text-xs">
              <Ear className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{sttLabel}</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <AudioLines className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{ttsLabel}</span>
            </div>
          </div>
          <button
            type="button"
            className="mt-2 flex w-full items-center justify-between rounded-md px-0.5 py-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
            onClick={() => onNavigate("lab")}
          >
            Change models
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            className="h-8 flex-1 justify-start gap-2 rounded-lg px-2.5 text-[12px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
            onClick={onOpenSettings}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Settings
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>

        <p className="px-1 text-[10px] leading-relaxed text-muted-foreground/60">
          Local speech · Cloud brain
        </p>
      </div>
    </div>
  )
}

function NavButton({
  active,
  onClick,
  icon,
  label,
  trailing,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
  trailing?: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors",
        active
          ? "bg-sidebar-accent font-medium text-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      )}
    >
      {icon}
      <span className="flex-1 text-left">{label}</span>
      {trailing}
    </button>
  )
}
