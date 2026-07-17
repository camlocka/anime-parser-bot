const DEFAULT_TIMEOUT_MS = 12_000;

export async function fetchWithTimeout(
  input: string | URL,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function cleanText(value: string | undefined | null): string | undefined {
  if (!value) return undefined;

  const cleaned = value
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || undefined;
}

export function normalizeForMatch(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function titleScore(query: string, candidate: string): number {
  const left = normalizeForMatch(query);
  const right = normalizeForMatch(candidate);
  if (!left || !right) return 0;
  if (left === right) return 100;

  let score = 0;
  if (right.includes(left)) score += 45;
  if (left.includes(right)) score += 25;

  const queryTokens = new Set(left.split(" "));
  const candidateTokens = new Set(right.split(" "));
  const overlap = [...queryTokens].filter((token) => candidateTokens.has(token)).length;
  score += (overlap / Math.max(queryTokens.size, candidateTokens.size)) * 50;

  return score;
}

export function uniqueStrings(values: Array<string | undefined | null>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value?.trim())).map((value) => value.trim()))];
}

export function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}
