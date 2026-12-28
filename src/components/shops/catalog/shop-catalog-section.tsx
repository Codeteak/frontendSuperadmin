"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ClockIcon, LayersIcon, ListPlusIcon, PackageIcon } from "lucide-react";

import {
  CatalogExtrasPanel,
  KindChip,
  NameCell,
} from "@/components/shops/catalog/catalog-extras-panel";
import { CatalogSubnav, type CatalogSubnavItem } from "@/components/shops/catalog/catalog-subnav";
import { ShopProductsTab } from "@/components/shops/shop-products-tab";
import type { ColumnDef } from "@/components/ui/data-table";
import { summarizeDaySessionHours } from "@/lib/catalog/day-session-hours";
import {
  listShopCatalogSessions,
  listShopDaySessions,
  listShopOptionGroups,
} from "@/lib/api/shop-catalog";
import { shopCatalogSummaryQuery, shopKeys } from "@/lib/queries/shops";
import type { ShopCatalogSession, ShopDaySession, ShopOptionGroup } from "@/types/api";

type View = "products" | "hours" | "sessions" | "add-ons";
const VIEWS: View[] = ["products", "hours", "sessions", "add-ons"];

const VIEW_COPY: Record<View, { title: string; description: string }> = {
  products: {
    title: "Products",
    description: "Everything on the shop's menu. Switch to Deleted to see soft-deleted products.",
  },
  hours: {
    title: "Hours (day sessions)",
    description:
      "When products can be ordered. Default sessions come with every shop and cannot be deleted.",
  },
  sessions: {
    title: "Catalog sessions",
    description: "Menu sections such as Today's Special that group products for the customer app.",
  },
  "add-ons": {
    title: "Add-ons & variants",
    description: "Option groups: sizes, toppings and other choices attached to products.",
  },
};

function formatUpdated(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

const updatedColumn = <T extends { updated_at: string; updated_by: string }>(): ColumnDef<T> => ({
  id: "updated_at",
  accessorFn: (row) => row.updated_at,
  header: "Updated",
  cell: ({ row }) => (
    <div className="text-xs">
      <p className="tabular-nums">{formatUpdated(row.original.updated_at)}</p>
      <p className="text-muted-foreground">by {row.original.updated_by.replaceAll("_", " ")}</p>
    </div>
  ),
  meta: { label: "Updated" },
  size: 120,
});

const productCountColumn = <T extends { product_count: number }>(): ColumnDef<T> => ({
  accessorKey: "product_count",
  header: "Products",
  cell: ({ row }) => (
    <span className={row.original.product_count === 0 ? "text-muted-foreground" : "tabular-nums"}>
      {row.original.product_count}
    </span>
  ),
  meta: { label: "Products" },
  size: 90,
});

const DAY_SESSION_COLUMNS: ColumnDef<ShopDaySession>[] = [
  {
    id: "name",
    accessorFn: (row) => `${row.name} ${row.key} ${row.name_alt ?? ""}`,
    header: "Session",
    cell: ({ row }) => (
      <NameCell name={row.original.name} sub={row.original.key} alt={row.original.name_alt} />
    ),
    meta: { label: "Session" },
    size: 200,
  },
  {
    id: "type",
    accessorFn: (row) => (row.is_system ? "default" : "custom"),
    header: "Type",
    cell: ({ row }) =>
      row.original.is_system ? <KindChip muted>Default</KindChip> : <KindChip>Shop created</KindChip>,
    meta: { label: "Type" },
    size: 110,
  },
  {
    id: "hours",
    accessorFn: (row) => summarizeDaySessionHours(row.is_all_day, row.schedule),
    header: "Hours",
    cell: ({ getValue }) => <span className="text-sm">{String(getValue())}</span>,
    meta: { label: "Hours" },
    size: 240,
  },
  productCountColumn<ShopDaySession>(),
  updatedColumn<ShopDaySession>(),
];

const CATALOG_SESSION_COLUMNS: ColumnDef<ShopCatalogSession>[] = [
  {
    id: "name",
    accessorFn: (row) => `${row.name} ${row.key} ${row.name_alt ?? ""}`,
    header: "Session",
    cell: ({ row }) => (
      <NameCell name={row.original.name} sub={row.original.key} alt={row.original.name_alt} />
    ),
    meta: { label: "Session" },
    size: 220,
  },
  {
    id: "type",
    accessorFn: (row) => (row.is_default ? "default" : "custom"),
    header: "Type",
    cell: ({ row }) =>
      row.original.is_default ? <KindChip muted>Default</KindChip> : <KindChip>Shop created</KindChip>,
    meta: { label: "Type" },
    size: 110,
  },
  productCountColumn<ShopCatalogSession>(),
  {
    accessorKey: "sort_order",
    header: "Sort",
    cell: ({ row }) => <span className="tabular-nums">{row.original.sort_order}</span>,
    meta: { label: "Sort" },
    size: 70,
  },
  updatedColumn<ShopCatalogSession>(),
];

function selectionText(group: ShopOptionGroup) {
  const range =
    group.selection_type === "single"
      ? "Pick 1"
      : group.min_select === group.max_select
        ? `Pick ${group.max_select}`
        : `Pick ${group.min_select}–${group.max_select}`;
  return group.required ? `${range} · required` : range;
}

const OPTION_GROUP_COLUMNS: ColumnDef<ShopOptionGroup>[] = [
  {
    id: "name",
    accessorFn: (row) => `${row.name} ${row.key} ${row.name_alt ?? ""}`,
    header: "Group",
    cell: ({ row }) => (
      <NameCell name={row.original.name} sub={row.original.key} alt={row.original.name_alt} />
    ),
    meta: { label: "Group" },
    size: 200,
  },
  {
    accessorKey: "kind",
    header: "Kind",
    cell: ({ row }) => (
      <KindChip>{row.original.kind === "variant" ? "Variant" : "Add-on"}</KindChip>
    ),
    meta: { label: "Kind" },
    size: 90,
  },
  {
    id: "selection",
    accessorFn: selectionText,
    header: "Selection",
    cell: ({ getValue }) => <span className="text-sm">{String(getValue())}</span>,
    meta: { label: "Selection" },
    size: 140,
  },
  {
    accessorKey: "option_count",
    header: "Options",
    cell: ({ row }) => (
      <span className={row.original.option_count === 0 ? "text-muted-foreground" : "tabular-nums"}>
        {row.original.option_count}
      </span>
    ),
    meta: { label: "Options" },
    size: 80,
  },
  {
    accessorKey: "target_count",
    header: "Links",
    cell: ({ row }) => (
      <span className={row.original.target_count === 0 ? "text-muted-foreground" : "tabular-nums"}>
        {row.original.target_count === 0
          ? "Nothing"
          : `${row.original.target_count} link${row.original.target_count === 1 ? "" : "s"}`}
      </span>
    ),
    meta: { label: "Links" },
    size: 100,
  },
  {
    accessorKey: "source",
    header: "Source",
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground">
        {row.original.source.replaceAll("_", " ")}
      </span>
    ),
    meta: { label: "Source" },
    size: 100,
  },
];

const neverProtected = () => false;
const isSystemSession = (row: ShopDaySession) => row.is_system;
const isDefaultSession = (row: ShopCatalogSession) => row.is_default;

export function ShopCatalogSection({ shopId }: { shopId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const raw = searchParams.get("view") as View | null;
  const view: View = raw && VIEWS.includes(raw) ? raw : "products";

  const setView = useCallback(
    (next: View) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === "products") params.delete("view");
      else params.set("view", next);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const summary = useQuery(shopCatalogSummaryQuery(shopId)).data;
  const items = useMemo<CatalogSubnavItem<View>[]>(
    () => [
      {
        key: "products",
        label: "Products",
        icon: PackageIcon,
        count: summary?.products.active,
        deleted: summary?.products.deleted,
      },
      {
        key: "hours",
        label: "Hours",
        icon: ClockIcon,
        count: summary?.day_sessions.total,
        deleted: summary?.day_sessions.inactive,
      },
      {
        key: "sessions",
        label: "Catalog sessions",
        icon: LayersIcon,
        count: summary?.catalog_sessions.total,
        deleted: summary?.catalog_sessions.inactive,
      },
      {
        key: "add-ons",
        label: "Add-ons & variants",
        icon: ListPlusIcon,
        count: summary?.option_groups.total,
        deleted: summary?.option_groups.inactive,
      },
    ],
    [summary],
  );

  const copy = VIEW_COPY[view];

  return (
    <div className="max-w-none">
      <div className="mb-6 space-y-3">
        <CatalogSubnav items={items} value={view} onChange={setView} />
        {view !== "products" ? (
          <div className="border-b pb-3">
            <h3 className="text-base font-semibold tracking-tight">{copy.title}</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">{copy.description}</p>
          </div>
        ) : null}
      </div>

      {view === "products" ? <ShopProductsTab shopId={shopId} /> : null}
      {view === "hours" ? (
        <CatalogExtrasPanel<ShopDaySession>
          shopId={shopId}
          kind="day-sessions"
          queryKey={shopKeys.catalog(shopId, "day-sessions")}
          load={() => listShopDaySessions(shopId)}
          noun={{ one: "session", many: "sessions" }}
          columns={DAY_SESSION_COLUMNS}
          isProtected={isSystemSession}
          protectedLabel="Default"
          protectedHint="Default session. Yaadro recreates it, so it cannot be deleted."
          softEffect="Products in it stop being orderable during these hours."
          hardEffect="The session is removed from every product. Products left with no session move to Full Day."
          emptyTitle="No day sessions"
          emptyDescription="Default sessions appear after the shop opens its session list once."
        />
      ) : null}
      {view === "sessions" ? (
        <CatalogExtrasPanel<ShopCatalogSession>
          shopId={shopId}
          kind="catalog-sessions"
          queryKey={shopKeys.catalog(shopId, "catalog-sessions")}
          load={() => listShopCatalogSessions(shopId)}
          noun={{ one: "catalog session", many: "catalog sessions" }}
          columns={CATALOG_SESSION_COLUMNS}
          isProtected={isDefaultSession}
          protectedLabel="Default"
          protectedHint="Default session (Today's Special). Yaadro recreates it, so it cannot be deleted."
          softEffect="The section is hidden from the customer app; its products are kept."
          hardEffect="The section and its product list are removed. The products themselves are kept."
          emptyTitle="No catalog sessions"
          emptyDescription="The default Today's Special session appears after the shop opens it once."
        />
      ) : null}
      {view === "add-ons" ? (
        <CatalogExtrasPanel<ShopOptionGroup>
          shopId={shopId}
          kind="option-groups"
          queryKey={shopKeys.catalog(shopId, "option-groups")}
          load={() => listShopOptionGroups(shopId)}
          noun={{ one: "option group", many: "option groups" }}
          columns={OPTION_GROUP_COLUMNS}
          isProtected={neverProtected}
          protectedLabel=""
          protectedHint=""
          softEffect="Customers stop seeing these choices on the linked products."
          hardEffect="The group, its options and its product links are removed. Past orders keep their text."
          emptyTitle="No add-ons or variants"
          emptyDescription="This shop has no option groups yet."
        />
      ) : null}
    </div>
  );
}
