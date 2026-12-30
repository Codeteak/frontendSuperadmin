"use client";

import { useState } from "react";
import { HashIcon } from "lucide-react";

import {
  ShopConfirmDialog,
  type ShopConfirmPhase,
} from "@/components/shops/shop-confirm-dialog";
import { Switch } from "@/components/ui/switch";
import { patchLinkFeatures } from "@/lib/api/pos";
import { parseApiFormError } from "@/lib/api-form-error";
import { appToast } from "@/lib/app-toast";
import type { PosYaadroOrderIds } from "@/types/api";

type ShopPosOrderIdPrefixProps = {
  shopId: string;
  shopName: string;
  posName: string;
  /** Current setting; null when off. */
  value: PosYaadroOrderIds | null;
  onChanged: () => Promise<unknown>;
};

/** Turns the YD- prefix on Yaadro order IDs on or off for a pull POS. */
export function ShopPosOrderIdPrefix({
  shopId,
  shopName,
  posName,
  value,
  onChanged,
}: ShopPosOrderIdPrefixProps) {
  const [open, setOpen] = useState(false);
  // Kept while the dialog is open so its text does not change after saving.
  const [enabling, setEnabling] = useState(false);
  const [phase, setPhase] = useState<ShopConfirmPhase>("confirm");
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPhase("loading");
    try {
      const link = await patchLinkFeatures(shopId, {
        yaadro_order_ids_enabled: enabling,
      });
      const ids = link.yaadro_order_ids;
      appToast.success(
        ids
          ? `Prefix turned on from order ${ids.prefix}${ids.from_order_id}. It takes about 2 minutes to apply.`
          : "Prefix turned off. It takes about 2 minutes to apply.",
      );
      setOpen(false);
      await onChanged();
    } catch (err) {
      setError(parseApiFormError(err, "Update failed").message);
      setPhase("error");
    }
  }

  return (
    <>
      <label className="mb-4 flex cursor-pointer items-start justify-between gap-4 rounded-lg border p-3">
        <span className="min-w-0">
          <span className="block text-sm font-medium">
            Add YD- to Yaadro order IDs
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {value
              ? `On from order ${value.prefix}${value.from_order_id}. Earlier orders keep their plain number.`
              : `Off. Use this when ${posName} order numbers can match Yaadro order numbers.`}
          </span>
        </span>
        <Switch
          checked={Boolean(value)}
          onCheckedChange={(checked) => {
            setEnabling(checked);
            setError(null);
            setPhase("confirm");
            setOpen(true);
          }}
        />
      </label>

      <ShopConfirmDialog
        open={open}
        phase={phase}
        title={enabling ? "Turn on the YD- prefix?" : "Turn off the YD- prefix?"}
        description={
          enabling
            ? `New Yaadro orders will reach ${posName} with a public_id like YD-46500. ${posName} must save public_id and send it back exactly as received. Earlier orders do not change.`
            : `New orders will reach ${posName} with a plain number again. Finish all open YD- orders first. After this, ${posName} can no longer update them.`
        }
        confirmLabel={enabling ? "Turn on" : "Turn off"}
        confirmVariant={enabling ? "default" : "destructive"}
        icon={HashIcon}
        shopName={shopName}
        shopId={shopId}
        loadingTitle="Saving…"
        errorTitle="Could not change the prefix"
        errorMessage={error}
        onOpenChange={setOpen}
        onConfirm={() => void confirm()}
        onRetry={() => void confirm()}
      />
    </>
  );
}
