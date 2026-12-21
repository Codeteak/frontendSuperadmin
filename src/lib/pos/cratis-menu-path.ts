export const CRATIS_DEFAULT_MENU_PATH = "/cratis/pos/";

/**
 * Turn what the admin typed into the path saved on the shop link.
 * Accepts `/cratis_test/pos/` or the full menu URL from Cratis. The host comes from the
 * base URL, and arg1/account/location are added by the backend, so both are dropped.
 */
export function parseCratisMenuPath(
  input: string,
  baseUrl: string,
): { path: string } | { error: string } {
  const value = input.trim();
  if (!value) {
    return { path: CRATIS_DEFAULT_MENU_PATH };
  }

  const host = /^https?:\/\/([^/?#]*)/i.exec(value)?.[1];
  const baseHost = /^https?:\/\/([^/?#]*)/i.exec(baseUrl.trim())?.[1];
  if (host && baseHost && host.toLowerCase() !== baseHost.toLowerCase()) {
    return {
      error: `The menu URL is on ${host} but the vendor base URL is ${baseHost}. They must match.`,
    };
  }

  const parts = value
    .replace(/^https?:\/\/[^/?#]*/i, "")
    .replace(/[?#].*$/, "")
    .split("/")
    .filter(Boolean);
  if (parts.length === 0 || parts.some((part) => !/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(part))) {
    return { error: "Enter a valid Cratis menu path, for example /cratis_test/pos/." };
  }
  return { path: `/${parts.join("/")}/` };
}
