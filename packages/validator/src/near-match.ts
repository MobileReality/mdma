const MIN_TYPO_LENGTH = 5;

/** Finds the known name that `name` most likely misspells. */
export function findNearMatch(name: string, known: Iterable<string>): string | undefined {
  const candidates = [...known].filter((candidate) => candidate !== name);
  return (
    candidates.find((candidate) => normalize(candidate) === normalize(name)) ??
    candidates.find((candidate) => isSingleTypo(normalize(name), normalize(candidate)))
  );
}

function normalize(name: string): string {
  return name.toLowerCase().replace(/[-_]/g, '');
}

/**
 * One swapped, missing, extra or wrong character. Names that differ in a digit or in their first
 * or last character are usually different names (`step1`/`step2`, `order`/`orders`,
 * `approver`/`approved`), so only a swap counts there.
 */
function isSingleTypo(a: string, b: string): boolean {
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
  if (isSwap) return true;
  return restA.length <= 1 && restB.length <= 1 && a[0] === b[0] && a.at(-1) === b.at(-1);
}
