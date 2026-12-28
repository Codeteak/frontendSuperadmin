"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArchiveRestoreIcon,
  EraserIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";

import {
  CatalogActionDialog,
  type CatalogAction,
} from "@/components/shops/catalog/catalog-action-dialog";
import { CatalogFilterChips } from "@/components/shops/catalog/catalog-subnav";
import { ShopProductFormDialog } from "@/components/shops/shop-product-form-dialog";
import { ShopProductsBulkDialog } from "@/components/shops/shop-products-bulk-dialog";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ApiError } from "@/lib/api";
import { parseApiFormError } from "@/lib/api-form-error";
import { appToast } from "@/lib/app-toast";
import { bulkRestoreShopProducts } from "@/lib/api/shop-catalog";
import { bulkDeleteShopProducts } from "@/lib/api/shops";
import { describeBulkOutcome } from "@/lib/catalog/bulk-outcome";
import {
  shopCatalogSummaryQuery,
  shopKeys,
  shopProductsQuery,
} from "@/lib/queries/shops";
import { formatCurrency } from "@/lib/utils";
import type { ShopProduct, ShopProductDeletedFilter } from "@/types/api";

const PRODUCT_NOUN = { one: "product", many: "products" };

function productName(product: ShopProduct) {
  return product.product_name ?? product.name ?? `#${product.id}`;
}

type ShopProductsTabProps = {
  shopId: string;
};

function errorMessage(err: unknown, fallback: string) {
  if (err instanceof ApiError) {
    return parseApiFormError(err, err.message).message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export function ShopProductsTab({ shopId }: ShopProductsTabProps) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editProductId, setEditProductId] = useState<number | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkMode, setBulkMode] = useState<"create" | "update" | "upsert">("upsert");
  const [deletedFilter, setDeletedFilter] =
    useState<ShopProductDeletedFilter>("exclude");
  const [pending, setPending] = useState<{
    action: CatalogAction;
    rows: ShopProduct[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  function openBulk(mode: "create" | "update" | "upsert" = "upsert") {
    setBulkMode(mode);
    setBulkOpen(true);
  }

  const productsQuery = useQuery(
    shopProductsQuery(shopId, { deleted: deletedFilter }),
  );
  const summary = useQuery(shopCatalogSummaryQuery(shopId)).data;
  const items = useMemo(() => productsQuery.data?.items ?? [], [productsQuery.data]);
  const loading = productsQuery.isPending;
  const error = productsQuery.error
    ? productsQuery.error instanceof Error
      ? productsQuery.error.message
      : "Failed to load products"
    : null;

  const selectableIds = useMemo(
    () =>
      items
        .map((p) => Number(p.id))
        .filter((id) => Number.isFinite(id) && id > 0),
    [items],
  );
  const allSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const someSelected = selectableIds.some((id) => selected.has(id));
  const selectedRows = items.filter((p) => selected.has(Number(p.id)));
  const selectedLive = selectedRows.filter((p) => !p.is_deleted);
  const selectedDeleted = selectedRows.filter((p) => p.is_deleted);

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: [...shopKeys.all, "products", shopId],
    });
    await queryClient.invalidateQueries({
      queryKey: [...shopKeys.all, "catalog", shopId],
    });
    setSelected(new Set());
  }

  function openCreate() {
    setFormMode("create");
    setEditProductId(null);
    setFormOpen(true);
  }

  function toggleSelected(id: number, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAll(checked: boolean) {
    if (!checked) {
      setSelected(new Set());
      return;
    }
    setSelected(new Set(selectableIds));
  }

  function openAction(action: CatalogAction, rows: ShopProduct[]) {
    const valid = rows.filter((p) => Number(p.id) > 0);
    if (valid.length) setPending({ action, rows: valid });
  }

  async function confirmAction() {
    if (!pending) return;
    const ids = pending.rows.map((p) => Number(p.id));
    setBusy(true);
    try {
      if (pending.action === "restore") {
        const result = await bulkRestoreShopProducts(shopId, ids);
        const outcome = describeBulkOutcome("Restored", PRODUCT_NOUN, result);
        appToast[outcome.tone](outcome.message);
      } else {
        const hard = pending.action === "hard";
        const result = await bulkDeleteShopProducts(shopId, ids, hard);
        const outcome = describeBulkOutcome(
          hard ? "Permanently deleted" : "Soft-deleted",
          PRODUCT_NOUN,
          {
            summary: result.summary,
            results: result.results.map((r) => ({
              ok: r.ok,
              error_code: r.error_code ?? null,
              warning_code: r.warning_code ?? null,
            })),
          },
        );
        appToast[outcome.tone](outcome.message);
      }
      setPending(null);
      await refresh();
    } catch (err) {
      appToast.error(errorMessage(err, "Action failed"));
    } finally {
      setBusy(false);
    }
  }

  const columns = useMemo<ColumnDef<ShopProduct>[]>(() => {
    return [
      {
        id: "select",
        enableSorting: false,
        enableHiding: false,
        header: () => (
          <input
            type="checkbox"
            className="size-4 accent-primary"
            aria-label="Select all products"
            checked={allSelected}
            ref={(el) => {
              if (el) el.indeterminate = someSelected && !allSelected;
            }}
            onChange={(e) => toggleAll(e.target.checked)}
          />
        ),
        cell: ({ row }) => {
          const id = Number(row.original.id);
          if (!Number.isFinite(id) || id <= 0) return null;
          return (
            <input
              type="checkbox"
              className="size-4 accent-primary"
              aria-label={`Select product ${id}`}
              checked={selected.has(id)}
              onChange={(e) => toggleSelected(id, e.target.checked)}
              onClick={(e) => e.stopPropagation()}
            />
          );
        },
        size: 44,
      },
      {
        accessorKey: "id",
        header: "ID",
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.id ?? "—"}</span>
        ),
        meta: { label: "ID" },
        size: 80,
      },
      {
        id: "product_name",
        accessorFn: (row) => row.product_name ?? row.name ?? "",
        header: "Product",
        cell: ({ row }) => {
          const name = row.original.product_name ?? row.original.name ?? "—";
          const alt = row.original.product_name_alt;
          return (
            <div className="min-w-0">
              <p className="truncate font-medium">{name}</p>
              {alt ? (
                <p className="truncate text-xs text-muted-foreground">{alt}</p>
              ) : null}
            </div>
          );
        },
        meta: { label: "Product" },
        size: 220,
      },
      {
        accessorKey: "price",
        header: "Price",
        cell: ({ row }) => {
          const price = row.original.price;
          if (price == null || price === "") return "—";
          const amount = Number(price);
          return (
            <span className="tabular-nums">
              {Number.isFinite(amount) ? formatCurrency(amount) : String(price)}
            </span>
          );
        },
        meta: { label: "Price" },
        size: 110,
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) =>
          row.original.is_deleted ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700">
              <span className="size-1.5 rounded-full bg-amber-500" />
              Deleted
            </span>
          ) : (
            <StatusBadge status={row.original.status} />
          ),
        meta: { label: "Status" },
        size: 110,
      },
      {
        accessorKey: "availability",
        header: "Availability",
        cell: ({ row }) => (
          <span className="capitalize">
            {String(
              row.original.availability ??
                (row.original.is_available === false
                  ? "out_of_stock"
                  : "in_stock"),
            ).replaceAll("_", " ")}
          </span>
        ),
        meta: { label: "Availability" },
        size: 130,
      },
      {
        accessorKey: "category_id",
        header: "Category",
        cell: ({ row }) => row.original.category_id ?? "—",
        meta: { label: "Category" },
        size: 90,
      },
      {
        accessorKey: "diet_type",
        header: "Diet",
        cell: ({ row }) =>
          row.original.diet_type
            ? String(row.original.diet_type).replaceAll("_", " ")
            : "—",
        meta: { label: "Diet" },
        size: 100,
      },
      {
        accessorKey: "catalog_role",
        header: "Role",
        cell: ({ row }) => (
          <span className="capitalize">
            {row.original.catalog_role
              ? String(row.original.catalog_role).replaceAll("_", " ")
              : "—"}
          </span>
        ),
        meta: { label: "Role" },
        size: 90,
      },
      {
        accessorKey: "sort_order",
        header: "Sort",
        cell: ({ row }) => row.original.sort_order ?? "—",
        meta: { label: "Sort" },
        size: 70,
      },
      {
        id: "actions",
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const product = row.original;
          const id = Number(product.id);
          if (product.is_deleted) {
            return (
              <div className="flex items-center justify-end gap-0.5">
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label="Restore product"
                        onClick={() => openAction("restore", [product])}
                      />
                    }
                  >
                    <ArchiveRestoreIcon className="size-3.5 text-emerald-700" />
                  </TooltipTrigger>
                  <TooltipContent>Restore</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        aria-label="Hard delete product"
                        onClick={() => openAction("hard", [product])}
                      />
                    }
                  >
                    <EraserIcon className="size-3.5" />
                  </TooltipTrigger>
                  <TooltipContent>Delete permanently</TooltipContent>
                </Tooltip>
              </div>
            );
          }
          return (
            <div className="flex items-center justify-end gap-0.5">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label="Edit product"
                      onClick={() => {
                        setFormMode("edit");
                        setEditProductId(id);
                        setFormOpen(true);
                      }}
                    />
                  }
                >
                  <PencilIcon className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>Edit</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label="Soft delete product"
                      onClick={() => openAction("soft", [product])}
                    />
                  }
                >
                  <Trash2Icon className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>Soft delete</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      aria-label="Hard delete product"
                      onClick={() => openAction("hard", [product])}
                    />
                  }
                >
                  <EraserIcon className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>Delete permanently</TooltipContent>
              </Tooltip>
            </div>
          );
        },
        size: 110,
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSelected, someSelected, selected]);

  const pendingCount = pending?.rows.length ?? 0;
  const pendingWhat =
    pendingCount === 1 ? `"${productName(pending!.rows[0]!)}"` : `${pendingCount} products`;
  const dialogCopy: Record<CatalogAction, { title: string; description: string }> = {
    soft: {
      title: `Soft delete ${pendingWhat}?`,
      description:
        "Hidden from the menu and the shop apps. You can restore from the Deleted filter.",
    },
    restore: {
      title: `Restore ${pendingWhat}?`,
      description:
        "Back on the menu. If the category was deleted too, it is restored with the product.",
    },
    hard: {
      title: `Delete ${pendingWhat} permanently?`,
      description:
        "Removes the product row, session and pre-booking links, add-on links and daily specials. Order lines keep their names but lose the product link. This cannot be undone.",
    },
  };
  const filterLabel =
    deletedFilter === "only" ? "deleted " : deletedFilter === "include" ? "" : "live ";

  return (
    <section className="max-w-none">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b pb-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold tracking-tight">Products</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {loading
              ? "Loading catalog…"
              : `${items.length} ${filterLabel}product${items.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void productsQuery.refetch()}
            disabled={productsQuery.isFetching}
          >
            <RefreshCwIcon
              className={`size-3.5 ${productsQuery.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openBulk("upsert")}
          >
            <UploadIcon className="size-3.5" />
            Import products
          </Button>
          <Button type="button" size="sm" onClick={openCreate}>
            <PlusIcon className="size-3.5" />
            Add product
          </Button>
        </div>
      </div>

      <div className="mb-4">
        <CatalogFilterChips
          label="Show products"
          value={deletedFilter}
          onChange={(next) => {
            setDeletedFilter(next);
            setSelected(new Set());
          }}
          chips={[
            { key: "exclude", label: "Live", count: summary?.products.active },
            { key: "only", label: "Deleted", count: summary?.products.deleted },
            {
              key: "include",
              label: "All",
              count: summary
                ? summary.products.active + summary.products.deleted
                : undefined,
            },
          ]}
        />
      </div>

      {selected.size > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
          <span className="text-sm font-medium">{selected.size} selected</span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </Button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedLive.length === 0 || busy}
              onClick={() => openAction("soft", selectedLive)}
            >
              <Trash2Icon className="size-3.5" />
              Soft delete{selectedLive.length ? ` (${selectedLive.length})` : ""}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedDeleted.length === 0 || busy}
              onClick={() => openAction("restore", selectedDeleted)}
            >
              <ArchiveRestoreIcon className="size-3.5" />
              Restore{selectedDeleted.length ? ` (${selectedDeleted.length})` : ""}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => openAction("hard", selectedRows)}
            >
              <EraserIcon className="size-3.5" />
              Delete permanently ({selectedRows.length})
            </Button>
          </div>
        </div>
      ) : null}

      {loading ? <LoadingState /> : null}
      {error ? (
        <ErrorState
          message={error}
          onRetry={() => void productsQuery.refetch()}
        />
      ) : null}
      {!loading && !error && items.length === 0 && deletedFilter === "only" ? (
        <EmptyState
          title="No deleted products"
          description="Soft-deleted products show here so you can restore or permanently delete them."
        />
      ) : null}
      {!loading && !error && items.length === 0 && deletedFilter !== "only" ? (
        <EmptyState
          title="No products"
          description="Create a product or import a CSV bulk-create file."
          action={
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={openCreate}>
                <PlusIcon className="size-3.5" />
                Add product
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openBulk("upsert")}
              >
                <UploadIcon className="size-3.5" />
                Import products
              </Button>
            </div>
          }
        />
      ) : null}
      {!loading && !error && items.length > 0 ? (
        <DataTable
          columns={columns}
          data={items}
          searchPlaceholder="Search products…"
          emptyMessage="No products match this search."
          getRowId={(row, index) => String(row.id ?? index)}
          rowClassName={(row) => (row.is_deleted ? "bg-amber-500/[0.03]" : undefined)}
          initialPageSize={25}
          pageSizeOptions={[10, 25, 50, 100]}
        />
      ) : null}

      <CatalogActionDialog
        open={pending !== null}
        action={pending?.action ?? "soft"}
        title={pending ? dialogCopy[pending.action].title : ""}
        description={pending ? dialogCopy[pending.action].description : ""}
        names={pendingCount > 1 ? pending!.rows.map(productName) : []}
        busy={busy}
        onOpenChange={(next) => {
          if (!next) setPending(null);
        }}
        onConfirm={() => void confirmAction()}
      />
      <ShopProductFormDialog
        shopId={shopId}
        mode={formMode}
        productId={editProductId}
        open={formOpen}
        onOpenChange={setFormOpen}
        onChanged={refresh}
      />
      <ShopProductsBulkDialog
        shopId={shopId}
        mode={bulkMode}
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        onChanged={refresh}
      />
    </section>
  );
}
