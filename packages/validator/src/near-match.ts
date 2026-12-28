const MIN_TYPO_LENGTH = 5;

/**
 * `strict` accepts only swapped characters or different case and separators. Any other single
 * edit often separates two real names (`contact_name`/`contract_name`), so it is good enough
 * for a suggestion but not as evidence of a typo.
 */
export function findNearMatch(
  name: string,
  known: Iterable<string>,
  { strict }: { strict: boolean },
): string | undefined {
  const target = normalize(name);
  const candidates = [...known].filter((candidate) => candidate !== name);
  return (
    candidates.find((candidate) => normalize(candidate) === target) ??
    candidates.find((candidate) => isSingleTypo(target, normalize(candidate), strict))
  );
}

function normalize(name: string): string {
  return name.toLowerCase().replace(/[-_]/g, '');
}

function isSingleTypo(a: string, b: string, strict: boolean): boolean {
  if (Math.min(a.length, b.length) < MIN_TYPO_LENGTH) return false;
  if (a.replace(/\D/g, '') !== b.replace(/\D/g, '')) return false;

  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const restA = a.slice(start, endA);
  const restB = b.slice(start, endB);
  const isSwap = restA.length === 2 && restB.length === 2 && restA === restB[1] + restB[0];
  return isSwap || (!strict && restA.length <= 1 && restB.length <= 1);
}
