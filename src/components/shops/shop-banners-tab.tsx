"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ExternalLinkIcon,
  FolderOpenIcon,
  ImageIcon,
  Link2Icon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";

import { ShopBannerFormDialog } from "@/components/shops/shop-banner-form-dialog";
import { DetailList } from "@/components/shared/detail-list";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { parseApiFormError } from "@/lib/api-form-error";
import { appToast } from "@/lib/app-toast";
import {
  deleteShopBanner,
  reorderShopBanners,
  updateShopBanner,
} from "@/lib/api/shops";
import {
  shopBannersQuery,
  shopCategoriesQuery,
  shopKeys,
  shopProductsQuery,
} from "@/lib/queries/shops";
import type { ShopBanner, ShopDetail } from "@/types/api";

const SHOP_BANNER_MAX = 6;

function ShopSection({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="max-w-4xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b pb-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold tracking-tight">{title}</h3>
          {description ? (
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function isEcomEnabled(shop: ShopDetail) {
  return Boolean(shop.features?.ecom_enabled ?? shop.ecom_enabled);
}

function shortenUrl(url: string) {
  try {
    const parsed = new URL(url);
    const path = `${parsed.pathname || ""}${parsed.search || ""}`;
    const hostPath = `${parsed.host}${path === "/" ? "" : path}`;
    return hostPath.length > 48 ? `${hostPath.slice(0, 45)}…` : hostPath;
  } catch {
    return url.length > 48 ? `${url.slice(0, 45)}…` : url;
  }
}

function resolveLinkLabel(
  banner: ShopBanner,
  productMap: Map<string, string>,
  categoryMap: Map<string, string>,
  catalogLoading: boolean,
) {
  if (!banner.link_type || !banner.link_value) {
    return {
      badge: "Photo only",
      title: "No click action",
      Icon: ImageIcon,
    };
  }
  if (banner.link_type === "product") {
    const name = productMap.get(String(banner.link_value));
    return {
      badge: "Product",
      title: name || (catalogLoading ? "Loading…" : "Product unavailable"),
      Icon: PackageIcon,
    };
  }
  if (banner.link_type === "category") {
    const name = categoryMap.get(String(banner.link_value));
    return {
      badge: "Category",
      title: name || (catalogLoading ? "Loading…" : "Category unavailable"),
      Icon: FolderOpenIcon,
    };
  }
  if (banner.link_type === "external") {
    return {
      badge: "Website",
      title: shortenUrl(banner.link_value),
      Icon: ExternalLinkIcon,
    };
  }
  return {
    badge: "Shop page",
    title: banner.link_value,
    Icon: Link2Icon,
  };
}

type ShopBannersTabProps = {
  shopId: string;
  shop: ShopDetail;
};

export function ShopBannersTab({ shopId, shop }: ShopBannersTabProps) {
  const queryClient = useQueryClient();
  const ecomEnabled = isEcomEnabled(shop);
  const bannersQuery = useQuery(shopBannersQuery(shopId));
  const productsQuery = useQuery(shopProductsQuery(shopId, { all: true }));
  const categoriesQuery = useQuery(shopCategoriesQuery(shopId));

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ShopBanner | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const banners = bannersQuery.data?.banners ?? [];
  const maxBanners = bannersQuery.data?.max_banners ?? SHOP_BANNER_MAX;
  const atLimit = banners.length >= maxBanners;
  const products = productsQuery.data?.items ?? [];
  const categories = categoriesQuery.data?.items ?? [];
  const catalogLoading = productsQuery.isPending || categoriesQuery.isPending;

  const productMap = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((row) => {
      if (row.id == null) return;
      map.set(
        String(row.id),
        String(row.product_name || row.name || `Product #${row.id}`),
      );
    });
    return map;
  }, [products]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((row) => {
      if (row.id == null) return;
      map.set(
        String(row.id),
        String(row.category_name || `Category #${row.id}`),
      );
    });
    return map;
  }, [categories]);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: shopKeys.banners(shopId) });
  }

  async function moveBanner(bannerId: number, direction: -1 | 1) {
    if (!ecomEnabled) return;
    const index = banners.findIndex((b) => b.id === bannerId);
    const swapIndex = index + direction;
    if (index < 0 || swapIndex < 0 || swapIndex >= banners.length) return;
    const orderedIds = banners.map((b) => b.id);
    const tmp = orderedIds[index]!;
    orderedIds[index] = orderedIds[swapIndex]!;
    orderedIds[swapIndex] = tmp;
    setBusyId(bannerId);
    try {
      await reorderShopBanners(shopId, orderedIds);
      appToast.success("Banner order updated.");
      await refresh();
    } catch (err) {
      const msg = parseApiFormError(err, "Reorder failed").message;
      appToast.error(msg);
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(banner: ShopBanner) {
    if (!ecomEnabled) return;
    setBusyId(banner.id);
    try {
      await updateShopBanner(shopId, banner.id, {
        is_active: !banner.is_active,
      });
      appToast.success(
        banner.is_active ? "Banner deactivated." : "Banner activated.",
      );
      await refresh();
    } catch (err) {
      const msg = parseApiFormError(err, "Update failed").message;
      appToast.error(msg);
    } finally {
      setBusyId(null);
    }
  }

  async function removeBanner(banner: ShopBanner) {
    if (!ecomEnabled) return;
    const ok = window.confirm(
      `Delete banner #${banner.id}? This cannot be undone.`,
    );
    if (!ok) return;
    setBusyId(banner.id);
    try {
      await deleteShopBanner(shopId, banner.id);
      appToast.success("Banner deleted.");
      await refresh();
    } catch (err) {
      const msg = parseApiFormError(err, "Delete failed").message;
      appToast.error(msg);
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<ShopBanner>[] = [
    {
      id: "thumb",
      header: "Image",
      cell: ({ row }) => {
        const banner = row.original;
        return (
          <div className="h-12 w-24 overflow-hidden rounded-md border bg-muted">
            {banner.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={banner.image_url}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-muted-foreground">
                <ImageIcon className="size-4" />
              </div>
            )}
          </div>
        );
      },
    },
    {
      id: "link",
      header: "Click action",
      cell: ({ row }) => {
        const link = resolveLinkLabel(
          row.original,
          productMap,
          categoryMap,
          catalogLoading,
        );
        const Icon = link.Icon;
        return (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon className="size-3.5 shrink-0" />
              {link.badge}
            </div>
            <p className="truncate text-sm font-medium" title={link.title}>
              {link.title}
            </p>
          </div>
        );
      },
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge status={row.original.is_active ? "active" : "inactive"} />
      ),
    },
    {
      id: "order",
      header: "Order",
      cell: ({ row }) => {
        const banner = row.original;
        const index = banners.findIndex((b) => b.id === banner.id);
        const disabled = !ecomEnabled || busyId === banner.id;
        return (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8"
              disabled={disabled || index <= 0}
              onClick={() => void moveBanner(banner.id, -1)}
              aria-label="Move up"
            >
              <ArrowUpIcon className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8"
              disabled={disabled || index >= banners.length - 1}
              onClick={() => void moveBanner(banner.id, 1)}
              aria-label="Move down"
            >
              <ArrowDownIcon className="size-3.5" />
            </Button>
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const banner = row.original;
        const disabled = !ecomEnabled || busyId === banner.id;
        return (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => void toggleActive(banner)}
            >
              {banner.is_active ? "Deactivate" : "Activate"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8"
              disabled={disabled}
              onClick={() => {
                setEditing(banner);
                setFormOpen(true);
              }}
              aria-label="Edit banner"
            >
              <PencilIcon className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8 text-destructive"
              disabled={disabled}
              onClick={() => void removeBanner(banner)}
              aria-label="Delete banner"
            >
              <Trash2Icon className="size-3.5" />
            </Button>
          </div>
        );
      },
    },
  ];

  if (bannersQuery.isPending) {
    return <LoadingState label="Loading banners…" />;
  }

  if (bannersQuery.error) {
    return (
      <ErrorState
        message={
          bannersQuery.error instanceof Error
            ? bannersQuery.error.message
            : "Could not load banners"
        }
        onRetry={() => void bannersQuery.refetch()}
      />
    );
  }

  return (
    <>
      <ShopSection
        title="Homepage banners"
        description={`Customer storefront carousel. ${banners.length}/${maxBanners} used.`}
        actions={
          <Button
            type="button"
            size="sm"
            disabled={!ecomEnabled || atLimit}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <PlusIcon className="size-3.5" />
            Add banner
          </Button>
        }
      >
        {!ecomEnabled ? (
          <div
            role="status"
            className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-900 dark:text-amber-100"
          >
            Ecom is disabled for this shop. You can view banners, but create /
            edit / reorder is locked until ecom is enabled on the Features or
            Ecom tab.
          </div>
        ) : null}

        <DetailList
          className="mb-4"
          items={[
            { label: "Banner slots", value: `${banners.length} / ${maxBanners}` },
            {
              label: "Active",
              value: String(banners.filter((b) => b.is_active).length),
            },
          ]}
        />

        {banners.length === 0 ? (
          <EmptyState
            title="No banners yet"
            description="Add up to 6 landscape slides for the shop homepage carousel."
          />
        ) : (
          <DataTable columns={columns} data={banners} />
        )}
      </ShopSection>

      <ShopBannerFormDialog
        open={formOpen}
        shopId={shopId}
        banner={editing}
        products={products}
        categories={categories}
        catalogLoading={catalogLoading}
        ecomEnabled={ecomEnabled}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
        onSaved={() => {
          appToast.success(editing ? "Banner updated." : "Banner created.");
          void refresh();
        }}
      />
    </>
  );
}
