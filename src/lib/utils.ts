import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Accepts only http/https absolute URLs to prevent javascript: or data: injection.
 */
export function isSafeExternalUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Detects RFC 2606 reserved example domains used exclusively in dev sample fixtures.
 */
export function isReservedExampleUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname === "example.com" ||
      parsed.hostname === "example.org" ||
      parsed.hostname === "example.net" ||
      parsed.hostname.endsWith(".example") ||
      parsed.hostname.endsWith(".example.com")
    );
  } catch {
    return false;
  }
}

export function getHostnameLabel(url: string | null | undefined): string {
  if (!url) return "Unavailable";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "External link";
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function uniqueStrings(values: readonly string[]): string[] {
  return Array.from(new Set(values));
}
