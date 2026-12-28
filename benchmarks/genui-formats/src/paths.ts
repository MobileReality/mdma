import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const PUBLISHED_RESULTS_DIR = resolve(ROOT, 'results');

/** BENCH_RESULTS_DIR keeps trial runs and opt-in models out of the published results. */
export const RESULTS_DIR = resolve(ROOT, process.env.BENCH_RESULTS_DIR || PUBLISHED_RESULTS_DIR);
export const USES_PUBLISHED_RESULTS = RESULTS_DIR === PUBLISHED_RESULTS_DIR;

export const LEDGER = join(RESULTS_DIR, 'generations.jsonl');
export const RAW_DIR = join(RESULTS_DIR, 'raw');
export const RESULTS_JSON = join(RESULTS_DIR, 'results.json');
export const REPORT_MD = join(RESULTS_DIR, 'REPORT.md');
