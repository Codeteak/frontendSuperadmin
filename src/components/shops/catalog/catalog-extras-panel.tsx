"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArchiveRestoreIcon,
  EraserIcon,
  LockIcon,
  RefreshCwIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

import {
  CatalogActionDialog,
  type CatalogAction,
} from "@/components/shops/catalog/catalog-action-dialog";
import { CatalogFilterChips } from "@/components/shops/catalog/catalog-subnav";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/api";
import { bulkDeleteShopCatalogExtras, bulkRestoreShopCatalogExtras } from "@/lib/api/shop-catalog";
import { appToast } from "@/lib/app-toast";
import { describeBulkOutcome } from "@/lib/catalog/bulk-outcome";
import { shopKeys } from "@/lib/queries/shops";
import { cn } from "@/lib/utils";
import type { ShopCatalogExtraKind, ShopCatalogListResponse } from "@/types/api";

export type CatalogExtraRow = { id: number; name: string; key: string; is_active: boolean };

type Filter = "all" | "active" | "deleted";

export type CatalogExtrasPanelProps<T extends CatalogExtraRow> = {
  shopId: string;
  kind: ShopCatalogExtraKind;
  queryKey: readonly unknown[];
  load: () => Promise<ShopCatalogListResponse<T>>;
  noun: { one: string; many: string };
  /** Content columns; select, status and actions are added here. */
  columns: ColumnDef<T>[];
  isProtected: (row: T) => boolean;
  protectedLabel: string;
  protectedHint: string;
  /** What soft delete does for this kind (shown in the confirm dialog). */
  softEffect: string;
  /** What hard delete does for this kind (shown in the confirm dialog). */
  hardEffect: string;
  emptyTitle: string;
  emptyDescription: string;
};

function errorMessage(err: unknown, fallback: string) {
  if (err instanceof ApiError || err instanceof Error) return err.message || fallback;
  return fallback;
}

export function StatusChip({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        active ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700",
      )}
    >
      <span
        className={cn("size-1.5 rounded-full", active ? "bg-emerald-500" : "bg-amber-500")}
      />
      {active ? "Active" : "Soft-deleted"}
    </span>
  );
}

export function KindChip({ children, muted = false }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium",
        muted ? "border-transparent bg-muted text-muted-foreground" : "border-border text-foreground",
      )}
    >
      {children}
    </span>
  );
}

/** Name with key underneath; shared first column. */
export function NameCell({ name, sub, alt }: { name: string; sub: string; alt?: string | null }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">{name}</p>
      <p className="truncate font-mono text-[11px] text-muted-foreground">
        {sub}
        {alt ? <span className="font-sans"> · {alt}</span> : null}
      </p>
    </div>
  );
}

export function CatalogExtrasPanel<T extends CatalogExtraRow>({
  shopId,
  kind,
  queryKey,
  load,
  noun,
  columns,
  isProtected,
  protectedLabel,
  protectedHint,
  softEffect,
  hardEffect,
  emptyTitle,
  emptyDescription,
}: CatalogExtrasPanelProps<T>) {
  const queryClient = useQueryClient();
  const listQuery = useQuery({ queryKey, queryFn: load });
  const items = useMemo(() => listQuery.data?.items ?? [], [listQuery.data]);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [pending, setPending] = useState<{ action: CatalogAction; ids: number[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const counts = useMemo(() => {
    const deleted = items.filter((row) => !row.is_active).length;
    return { all: items.length, active: items.length - deleted, deleted };
  }, [items]);

  const visible = useMemo(
    () =>
      items.filter((row) =>
        filter === "all" ? true : filter === "active" ? row.is_active : !row.is_active,
      ),
    [items, filter],
  );

  const selectableIds = useMemo(
    () => visible.filter((row) => !isProtected(row)).map((row) => row.id),
    [visible, isProtected],
  );
  const selectedRows = useMemo(
    () => items.filter((row) => selected.has(row.id)),
    [items, selected],
  );
  const selectedActive = selectedRows.filter((row) => row.is_active);
  const selectedDeleted = selectedRows.filter((row) => !row.is_active);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const someSelected = selectableIds.some((id) => selected.has(id));
  const protectedCount = items.filter(isProtected).length;

  function toggle(id: number, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function open(action: CatalogAction, rows: T[]) {
    const ids = rows.filter((row) => !isProtected(row)).map((row) => row.id);
    if (ids.length) setPending({ action, ids });
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      const result =
        pending.action === "restore"
          ? await bulkRestoreShopCatalogExtras(shopId, kind, pending.ids)
          : await bulkDeleteShopCatalogExtras(shopId, kind, pending.ids, pending.action === "hard");
      const verb =
        pending.action === "restore"
          ? "Restored"
          : pending.action === "hard"
            ? "Permanently deleted"
            : "Soft-deleted";
      const outcome = describeBulkOutcome(verb, noun, result);
      appToast[outcome.tone](outcome.message);
      setSelected(new Set());
      setPending(null);
    } catch (err) {
      appToast.error(errorMessage(err, "Action failed"));
    } finally {
      setBusy(false);
      // Counts, products' sessions and add-on flags can all change.
      await queryClient.invalidateQueries({ queryKey: [...shopKeys.all, "catalog", shopId] });
      await queryClient.invalidateQueries({ queryKey: [...shopKeys.all, "products", shopId] });
    }
  }

  const tableColumns = useMemo<ColumnDef<T>[]>(
    () => [
      {
        id: "select",
        enableSorting: false,
        enableHiding: false,
        header: () => (
          <input
            type="checkbox"
            className="size-4 accent-primary"
            aria-label={`Select all ${noun.many}`}
            checked={allSelected}
            disabled={selectableIds.length === 0}
            ref={(el) => {
              if (el) el.indeterminate = someSelected && !allSelected;
            }}
            onChange={(e) =>
              setSelected(e.target.checked ? new Set(selectableIds) : new Set())
            }
          />
        ),
        cell: ({ row }) =>
          isProtected(row.original) ? (
            <Tooltip>
              <TooltipTrigger
                render={<span className="inline-flex size-4 items-center justify-center" />}
              >
                <LockIcon className="size-3.5 text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent>{protectedHint}</TooltipContent>
            </Tooltip>
          ) : (
            <input
              type="checkbox"
              className="size-4 accent-primary"
              aria-label={`Select ${row.original.name}`}
              checked={selected.has(row.original.id)}
              onChange={(e) => toggle(row.original.id, e.target.checked)}
            />
          ),
        size: 44,
      },
      ...columns,
      {
        id: "status",
        accessorFn: (row) => (row.is_active ? "active" : "deleted"),
        header: "Status",
        cell: ({ row }) => <StatusChip active={row.original.is_active} />,
        meta: { label: "Status" },
        size: 120,
      },
      {
        id: "actions",
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const item = row.original;
          if (isProtected(item)) {
            return (
              <div className="flex justify-end">
                <KindChip muted>
                  <LockIcon className="size-3" />
                  {protectedLabel}
                </KindChip>
              </div>
            );
          }
          return (
            <div className="flex items-center justify-end gap-0.5">
              {item.is_active ? (
                <RowAction label="Soft delete" onClick={() => open("soft", [item])}>
                  <Trash2Icon className="size-3.5" />
                </RowAction>
              ) : (
                <RowAction label="Restore" onClick={() => open("restore", [item])}>
                  <ArchiveRestoreIcon className="size-3.5 text-emerald-700" />
                </RowAction>
              )}
              <RowAction label="Delete permanently" destructive onClick={() => open("hard", [item])}>
                <EraserIcon className="size-3.5" />
              </RowAction>
            </div>
          );
        },
        size: 96,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [columns, selected, allSelected, someSelected, selectableIds, isProtected],
  );

  const pendingRows = pending ? items.filter((row) => pending.ids.includes(row.id)) : [];
  const many = pendingRows.length === 1 ? noun.one : `${pendingRows.length} ${noun.many}`;
  const it = pendingRows.length === 1 ? "it" : "them";
  const It = pendingRows.length === 1 ? "It becomes" : "They become";
  const dialogCopy: Record<CatalogAction, { title: string; description: string }> = {
    soft: {
      title: `Soft delete ${many}?`,
      description: `${softEffect} You can restore ${it} later from the Soft-deleted filter.`,
    },
    restore: {
      title: `Restore ${many}?`,
      description: `${It} active again and show${pendingRows.length === 1 ? "s" : ""} in the shop's apps.`,
    },
    hard: {
      title: `Delete ${many} permanently?`,
      description: `${hardEffect} This cannot be undone.`,
    },
  };

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <CatalogFilterChips
          label={`Filter ${noun.many}`}
          value={filter}
          onChange={(next) => {
            setFilter(next);
            setSelected(new Set());
          }}
          chips={[
            { key: "all", label: "All", count: counts.all },
            { key: "active", label: "Active", count: counts.active },
            { key: "deleted", label: "Soft-deleted", count: counts.deleted },
          ]}
        />
        <div className="flex items-center gap-2">
          {protectedCount > 0 ? (
            <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
              <LockIcon className="size-3" />
              {protectedCount} default {protectedCount === 1 ? noun.one : noun.many} protected
            </span>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void listQuery.refetch()}
            disabled={listQuery.isFetching}
          >
            <RefreshCwIcon className={cn("size-3.5", listQuery.isFetching && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      {selected.size > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
          <span className="text-sm font-medium">{selected.size} selected</span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setSelected(new Set())}
            aria-label="Clear selection"
          >
            <XIcon className="size-3" />
            Clear
          </Button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedActive.length === 0}
              onClick={() => open("soft", selectedActive)}
            >
              <Trash2Icon className="size-3.5" />
              Soft delete{selectedActive.length ? ` (${selectedActive.length})` : ""}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedDeleted.length === 0}
              onClick={() => open("restore", selectedDeleted)}
            >
              <ArchiveRestoreIcon className="size-3.5" />
              Restore{selectedDeleted.length ? ` (${selectedDeleted.length})` : ""}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => open("hard", selectedRows)}
            >
              <EraserIcon className="size-3.5" />
              Delete permanently ({selectedRows.length})
            </Button>
          </div>
        </div>
      ) : null}

      {listQuery.isPending ? <LoadingState /> : null}
      {listQuery.error ? (
        <ErrorState
          message={errorMessage(listQuery.error, `Failed to load ${noun.many}`)}
          onRetry={() => void listQuery.refetch()}
        />
      ) : null}
      {!listQuery.isPending && !listQuery.error && items.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : null}
      {!listQuery.isPending && !listQuery.error && items.length > 0 ? (
        <DataTable
          columns={tableColumns}
          data={visible}
          searchPlaceholder={`Search ${noun.many}…`}
          emptyMessage={
            filter === "deleted" ? `No soft-deleted ${noun.many}.` : `No ${noun.many} match.`
          }
          getRowId={(row) => String(row.id)}
          rowClassName={(row) => (row.is_active ? undefined : "bg-amber-500/[0.03]")}
          initialPageSize={25}
          pageSizeOptions={[10, 25, 50, 100]}
        />
      ) : null}

      <CatalogActionDialog
        open={pending !== null}
        action={pending?.action ?? "soft"}
        title={pending ? dialogCopy[pending.action].title : ""}
        description={pending ? dialogCopy[pending.action].description : ""}
        names={pendingRows.map((row) => row.name)}
        busy={busy}
        onOpenChange={(next) => {
          if (!next) setPending(null);
        }}
        onConfirm={() => void confirm()}
      />
    </section>
  );
}

function RowAction({
  label,
  destructive = false,
  onClick,
  children,
}: {
  label: string;
  destructive?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={label}
            className={destructive ? "text-destructive hover:text-destructive" : undefined}
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
