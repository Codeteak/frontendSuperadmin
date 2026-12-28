"use client";

import { ArchiveRestoreIcon, EraserIcon, Loader2Icon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type CatalogAction = "soft" | "hard" | "restore";

const ACTION_UI: Record<
  CatalogAction,
  { icon: typeof Trash2Icon; tone: string; button: "default" | "destructive"; label: string }
> = {
  soft: {
    icon: Trash2Icon,
    tone: "bg-amber-500/10 text-amber-700",
    button: "default",
    label: "Soft delete",
  },
  restore: {
    icon: ArchiveRestoreIcon,
    tone: "bg-emerald-500/10 text-emerald-700",
    button: "default",
    label: "Restore",
  },
  hard: {
    icon: EraserIcon,
    tone: "bg-destructive/10 text-destructive",
    button: "destructive",
    label: "Delete permanently",
  },
};

type CatalogActionDialogProps = {
  open: boolean;
  action: CatalogAction;
  title: string;
  description: string;
  /** Names of the affected rows; the first few are shown. */
  names: string[];
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

const PREVIEW = 6;

/** Confirm step for soft delete, restore and hard delete in the catalog views. */
export function CatalogActionDialog({
  open,
  action,
  title,
  description,
  names,
  busy,
  onOpenChange,
  onConfirm,
}: CatalogActionDialogProps) {
  const ui = ACTION_UI[action];
  const Icon = ui.icon;
  const rest = names.length - PREVIEW;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && busy) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="gap-0 overflow-hidden border bg-card p-0 shadow-xl sm:max-w-md"
      >
        <div className="p-6 pb-5">
          <DialogHeader className="gap-3 text-left">
            <div className={cn("flex size-11 items-center justify-center rounded-2xl", ui.tone)}>
              <Icon className="size-5" />
            </div>
            <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              {description}
            </DialogDescription>
          </DialogHeader>
          {names.length > 0 ? (
            <ul className="mt-5 max-h-40 space-y-1 overflow-y-auto rounded-xl border bg-muted/40 p-3 text-sm">
              {names.slice(0, PREVIEW).map((name, index) => (
                <li key={`${name}-${index}`} className="truncate">
                  {name}
                </li>
              ))}
              {rest > 0 ? (
                <li className="text-muted-foreground">and {rest} more</li>
              ) : null}
            </ul>
          ) : null}
        </div>
        <DialogFooter className="mx-0 mb-0 gap-2 sm:justify-end">
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant={ui.button} disabled={busy} onClick={onConfirm}>
            {busy ? <Loader2Icon className="size-3.5 animate-spin" /> : <Icon className="size-3.5" />}
            {ui.label}
            {names.length > 1 ? ` (${names.length})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
