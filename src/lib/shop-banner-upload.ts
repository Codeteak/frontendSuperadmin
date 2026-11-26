import {
  isDevelopmentMode,
  mockVerifyShopBannerUpload,
} from "@/lib/mock-data";
import {
  presignShopBannerUpload,
  verifyShopBannerUpload,
} from "@/lib/api/shops";

export const SHOP_BANNER_IMAGE_MAX_BYTES = 3 * 1024 * 1024;
export const SHOP_BANNER_MIN_WIDTH_PX = 600;
export const SHOP_BANNER_MAX_ASPECT_RATIO = 3.5;
export const SHOP_BANNER_ACCEPT = "image/jpeg,image/png,image/webp";
export const SHOP_BANNER_ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type ShopBannerImageMime = "image/jpeg" | "image/png" | "image/webp";

export type ShopBannerFileSelection = {
  file: File;
  previewUrl: string;
  contentType: ShopBannerImageMime;
};

function readImageDimensions(
  file: File,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read this image. Try another file."));
    };
    img.src = objectUrl;
  });
}

export async function assertShopBannerLandscape(file: File): Promise<void> {
  const dims = await readImageDimensions(file);
  if (dims.width < SHOP_BANNER_MIN_WIDTH_PX) {
    throw new Error(
      `Please use a wider photo (at least ${SHOP_BANNER_MIN_WIDTH_PX}px wide).`,
    );
  }
  if (dims.width < dims.height) {
    throw new Error(
      "Please use a wide photo (landscape), not a tall phone photo.",
    );
  }
  const ratio = dims.width / dims.height;
  if (ratio > SHOP_BANNER_MAX_ASPECT_RATIO) {
    throw new Error(
      "This photo is too wide. Please use a normal landscape photo.",
    );
  }
}

export async function readShopBannerFile(
  file: File,
): Promise<ShopBannerFileSelection> {
  if (!SHOP_BANNER_ALLOWED_TYPES.has(file.type)) {
    throw new Error("Use a JPEG, PNG, or WebP image.");
  }
  if (file.size > SHOP_BANNER_IMAGE_MAX_BYTES) {
    throw new Error("Photo is too large. Please keep it under 3 MB.");
  }
  await assertShopBannerLandscape(file);
  return {
    file,
    previewUrl: URL.createObjectURL(file),
    contentType: file.type as ShopBannerImageMime,
  };
}

export function revokeShopBannerPreview(
  selection: ShopBannerFileSelection | null,
) {
  if (!selection?.previewUrl.startsWith("blob:")) return;
  URL.revokeObjectURL(selection.previewUrl);
}

/**
 * Presign → PUT → verify for shop_banner (public R2).
 * Returns durable image_s3_key for banner create/update.
 */
export async function uploadShopBannerImage(
  shopId: string,
  file: File,
): Promise<{ image_s3_key: string }> {
  if (!(file instanceof Blob)) {
    throw new Error("Please select a banner image");
  }
  if (file.size > SHOP_BANNER_IMAGE_MAX_BYTES) {
    throw new Error("Banner image must be 3 MB or smaller");
  }

  const contentType = String(file.type || "").toLowerCase();
  if (
    contentType !== "image/jpeg" &&
    contentType !== "image/png" &&
    contentType !== "image/webp"
  ) {
    throw new Error("Banner image must be JPEG, PNG, or WebP");
  }

  const mime = contentType as ShopBannerImageMime;
  const presign = await presignShopBannerUpload(shopId, {
    content_type: mime,
    content_length: file.size,
  });

  if (!presign.upload_url || !presign.path_key) {
    throw new Error("Failed to prepare banner upload");
  }

  if (isDevelopmentMode()) {
    const verified = await mockVerifyShopBannerUpload(shopId, presign.path_key);
    return { image_s3_key: verified.path_key };
  }

  const requiredHeaders = presign.required_headers || {
    "Content-Type": mime,
  };
  const putHeaders = new Headers();
  Object.entries(requiredHeaders).forEach(([key, value]) => {
    if (value != null) putHeaders.set(key, String(value));
  });
  if (!putHeaders.has("Content-Type")) {
    putHeaders.set("Content-Type", mime);
  }

  const putRes = await fetch(presign.upload_url, {
    method: "PUT",
    headers: putHeaders,
    body: file,
  });
  if (!putRes.ok) {
    throw new Error("Failed to upload banner image to storage");
  }

  const verified = await verifyShopBannerUpload(shopId, {
    path_key: presign.path_key,
    content_type: mime,
  });
  const durableKey = verified.path_key;
  if (!durableKey) {
    throw new Error("Banner image verification failed");
  }
  return { image_s3_key: durableKey };
}
