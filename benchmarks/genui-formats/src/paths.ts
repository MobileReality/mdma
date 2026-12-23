import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** BENCH_RESULTS_DIR keeps trial runs and opt-in models out of the published results. */
export const RESULTS_DIR = join(ROOT, process.env.BENCH_RESULTS_DIR ?? 'results');
export const USES_PUBLISHED_RESULTS = !process.env.BENCH_RESULTS_DIR;

export const LEDGER = join(RESULTS_DIR, 'generations.jsonl');
export const RAW_DIR = join(RESULTS_DIR, 'raw');
export const RESULTS_JSON = join(RESULTS_DIR, 'results.json');
export const REPORT_MD = join(RESULTS_DIR, 'REPORT.md');
