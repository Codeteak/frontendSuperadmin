"use client";

import { useCallback, useRef, useState } from "react";
import { ImagePlusIcon, Loader2Icon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  readShopBannerFile,
  revokeShopBannerPreview,
  SHOP_BANNER_ACCEPT,
  type ShopBannerFileSelection,
} from "@/lib/shop-banner-upload";
import { cn } from "@/lib/utils";

type ShopBannerImageDropzoneProps = {
  value: ShopBannerFileSelection | null;
  onChange: (value: ShopBannerFileSelection | null) => void;
  existingImageUrl?: string | null;
  disabled?: boolean;
  error?: string | null;
  required?: boolean;
  className?: string;
};

export function ShopBannerImageDropzone({
  value,
  onChange,
  existingImageUrl,
  disabled = false,
  error,
  required = false,
  className,
}: ShopBannerImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayError = error ?? localError;
  const previewSrc =
    value?.previewUrl ||
    (typeof existingImageUrl === "string" && existingImageUrl.trim()
      ? existingImageUrl.trim()
      : null);

  const applyFile = useCallback(
    async (file: File | undefined) => {
      if (!file || disabled) return;
      setLocalError(null);
      setBusy(true);
      try {
        const next = await readShopBannerFile(file);
        revokeShopBannerPreview(value);
        onChange(next);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "This photo cannot be used. Please try another.";
        setLocalError(message);
        revokeShopBannerPreview(value);
        onChange(null);
      } finally {
        setBusy(false);
        if (inputRef.current) inputRef.current.value = "";
      }
    },
    [disabled, onChange, value],
  );

  function handleRemove() {
    if (disabled || busy) return;
    revokeShopBannerPreview(value);
    onChange(null);
    setLocalError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className={cn("w-full", className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Banner photo
          {required ? <span className="ml-1 text-destructive">*</span> : null}
        </p>
        {value || existingImageUrl ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto px-0 text-xs text-muted-foreground"
            disabled={disabled || busy}
            onClick={handleRemove}
          >
            <Trash2Icon className="size-3.5" />
            Clear
          </Button>
        ) : null}
      </div>

      <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
        Use a wide photo (JPG, PNG, or WebP). Best size about 1200 × 600. Max 3
        MB.
      </p>

      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Upload banner photo"
        aria-disabled={disabled}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onClick={() => {
          if (!disabled && !busy) inputRef.current?.click();
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void applyFile(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "relative aspect-[2/1] w-full overflow-hidden rounded-xl border border-dashed bg-muted/30 transition-colors",
          dragging && "border-primary bg-primary/5",
          disabled && "pointer-events-none opacity-60",
          displayError && "border-destructive/50",
        )}
      >
        {previewSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewSrc}
            alt="Banner preview"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-muted-foreground">
            {busy ? (
              <Loader2Icon className="size-6 animate-spin" />
            ) : (
              <ImagePlusIcon className="size-6" />
            )}
            <p className="text-sm">
              {busy ? "Checking photo…" : "Drop a landscape photo or click to browse"}
            </p>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={SHOP_BANNER_ACCEPT}
        className="hidden"
        disabled={disabled || busy}
        onChange={(e) => void applyFile(e.target.files?.[0])}
      />

      {displayError ? (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {displayError}
        </p>
      ) : null}
    </div>
  );
}
