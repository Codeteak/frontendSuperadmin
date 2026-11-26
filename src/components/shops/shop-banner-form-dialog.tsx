"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2Icon } from "lucide-react";

import { ShopBannerImageDropzone } from "@/components/shops/shop-banner-image-dropzone";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { parseApiFormError } from "@/lib/api-form-error";
import {
  createShopBanner,
  updateShopBanner,
} from "@/lib/api/shops";
import {
  revokeShopBannerPreview,
  uploadShopBannerImage,
  type ShopBannerFileSelection,
} from "@/lib/shop-banner-upload";
import type {
  ShopBanner,
  ShopBannerLinkType,
  ShopCategory,
  ShopProduct,
} from "@/types/api";

const LINK_OPTIONS: Array<{
  id: "" | ShopBannerLinkType;
  label: string;
  help: string;
}> = [
  {
    id: "",
    label: "No click",
    help: "Display-only banner. Nothing happens when tapped.",
  },
  {
    id: "product",
    label: "Open a product",
    help: "Customer opens one of this shop’s products.",
  },
  {
    id: "category",
    label: "Open a category",
    help: "Customer opens one of this shop’s categories.",
  },
  {
    id: "external",
    label: "Open a website",
    help: "Customer opens an external HTTPS link.",
  },
  {
    id: "path",
    label: "Open a shop page",
    help: "Customer opens an in-app path (e.g. /menu).",
  },
];

type FormState = {
  linkType: "" | ShopBannerLinkType;
  linkValue: string;
  isActive: boolean;
  image: ShopBannerFileSelection | null;
  existingImageUrl: string | null;
  existingImageKey: string | null;
};

function emptyForm(): FormState {
  return {
    linkType: "",
    linkValue: "",
    isActive: true,
    image: null,
    existingImageUrl: null,
    existingImageKey: null,
  };
}

function formFromBanner(banner: ShopBanner): FormState {
  return {
    linkType: (banner.link_type as ShopBannerLinkType | null) ?? "",
    linkValue: banner.link_value ?? "",
    isActive: banner.is_active !== false,
    image: null,
    existingImageUrl: banner.image_url,
    existingImageKey: banner.image_s3_key,
  };
}

type ShopBannerFormDialogProps = {
  open: boolean;
  shopId: string;
  banner: ShopBanner | null;
  products: ShopProduct[];
  categories: ShopCategory[];
  catalogLoading?: boolean;
  /** Soft gate: edits blocked when shop ecom is off. */
  ecomEnabled?: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

export function ShopBannerFormDialog({
  open,
  shopId,
  banner,
  products,
  categories,
  catalogLoading = false,
  ecomEnabled = true,
  onOpenChange,
  onSaved,
}: ShopBannerFormDialogProps) {
  const editing = Boolean(banner);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mutationsDisabled = saving || !ecomEnabled;

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(banner ? formFromBanner(banner) : emptyForm());
  }, [open, banner]);

  useEffect(() => {
    if (open) return;
    setForm((prev) => {
      revokeShopBannerPreview(prev.image);
      return emptyForm();
    });
  }, [open]);

  const linkHelp =
    LINK_OPTIONS.find((opt) => opt.id === form.linkType)?.help ?? "";

  const productOptions = useMemo(
    () =>
      products
        .map((p) => ({
          id: String(p.id ?? ""),
          label: String(p.product_name || p.name || `Product #${p.id}`),
        }))
        .filter((p) => p.id),
    [products],
  );

  const categoryOptions = useMemo(
    () =>
      categories
        .map((c) => ({
          id: String(c.id ?? ""),
          label: String(c.category_name || `Category #${c.id}`),
        }))
        .filter((c) => c.id),
    [categories],
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!ecomEnabled) {
      setError("Enable ecom for this shop before editing banners.");
      return;
    }
    setSaving(true);
    try {
      let imageS3Key = form.existingImageKey;
      if (form.image?.file) {
        const uploaded = await uploadShopBannerImage(shopId, form.image.file);
        imageS3Key = uploaded.image_s3_key;
      }
      if (!imageS3Key) {
        throw new Error("Banner photo is required");
      }

      const hasLink = Boolean(form.linkType && form.linkValue.trim());
      if (form.linkType && !form.linkValue.trim()) {
        throw new Error("Link value is required for the selected link type");
      }

      if (editing && banner) {
        const clearLink = !hasLink && Boolean(banner.link_type || banner.link_value);
        await updateShopBanner(shopId, banner.id, {
          ...(form.image?.file ? { image_s3_key: imageS3Key } : {}),
          ...(clearLink
            ? { clear_link: true }
            : hasLink
              ? {
                  link_type: form.linkType as ShopBannerLinkType,
                  link_value: form.linkValue.trim(),
                }
              : {}),
          is_active: form.isActive,
        });
      } else {
        await createShopBanner(shopId, {
          image_s3_key: imageS3Key,
          link_type: hasLink ? (form.linkType as ShopBannerLinkType) : null,
          link_value: hasLink ? form.linkValue.trim() : null,
          is_active: form.isActive,
        });
      }

      revokeShopBannerPreview(form.image);
      onSaved();
      onOpenChange(false);
    } catch (err) {
      const msg = parseApiFormError(err, "Could not save banner").message;
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit banner" : "Add banner"}</DialogTitle>
          <DialogDescription>
            Homepage carousel slide for this shop. Link is optional.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          {!ecomEnabled ? (
            <div
              role="status"
              className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm"
            >
              Ecom is disabled. Banner changes are locked until ecom is enabled.
            </div>
          ) : null}

          <ShopBannerImageDropzone
            value={form.image}
            existingImageUrl={form.image ? null : form.existingImageUrl}
            required={!editing}
            disabled={mutationsDisabled}
            onChange={(image) =>
              setForm((prev) => ({
                ...prev,
                image,
                ...(image
                  ? {}
                  : { existingImageUrl: null, existingImageKey: null }),
              }))
            }
          />

          <div className="space-y-1.5">
            <Label className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Click action
            </Label>
            <Select
              value={form.linkType || "none"}
              onValueChange={(value) =>
                setForm((prev) => ({
                  ...prev,
                  linkType:
                    !value || value === "none"
                      ? ""
                      : (String(value) as ShopBannerLinkType),
                  linkValue: "",
                }))
              }
              disabled={mutationsDisabled}
            >
              <SelectTrigger>
                <SelectValue placeholder="No click" />
              </SelectTrigger>
              <SelectContent>
                {LINK_OPTIONS.map((opt) => (
                  <SelectItem key={opt.id || "none"} value={opt.id || "none"}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{linkHelp}</p>
          </div>

          {form.linkType === "product" ? (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Product
              </Label>
              <Select
                value={form.linkValue || undefined}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    linkValue: value == null ? "" : String(value),
                  }))
                }
                disabled={mutationsDisabled || catalogLoading}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      catalogLoading ? "Loading products…" : "Select product"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {productOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {form.linkType === "category" ? (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Category
              </Label>
              <Select
                value={form.linkValue || undefined}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    linkValue: value == null ? "" : String(value),
                  }))
                }
                disabled={mutationsDisabled || catalogLoading}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      catalogLoading ? "Loading categories…" : "Select category"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {form.linkType === "external" ? (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Website URL
              </Label>
              <Input
                value={form.linkValue}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, linkValue: e.target.value }))
                }
                placeholder="https://example.com"
                disabled={mutationsDisabled}
              />
            </div>
          ) : null}

          {form.linkType === "path" ? (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Shop path
              </Label>
              <Input
                value={form.linkValue}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, linkValue: e.target.value }))
                }
                placeholder="/menu"
                disabled={mutationsDisabled}
              />
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
            <div>
              <p className="text-sm font-medium">Active</p>
              <p className="text-xs text-muted-foreground">
                Inactive banners stay hidden on the storefront.
              </p>
            </div>
            <Switch
              checked={form.isActive}
              onCheckedChange={(checked) =>
                setForm((prev) => ({ ...prev, isActive: Boolean(checked) }))
              }
              disabled={mutationsDisabled}
            />
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
            >
              {error}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutationsDisabled}>
              {saving ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  Saving…
                </>
              ) : editing ? (
                "Save changes"
              ) : (
                "Add banner"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
