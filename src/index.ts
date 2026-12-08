/**
 * Programmatic API. The CLI is a thin wrapper around `scan()`.
 *
 * @example
 *   import { scan } from 'supalint';
 *   const { findings } = await scan('./my-app');
 */
export {
  scan,
  runRules,
  isSuppressedByComment,
  type ScanOptions,
  type FullScanResult,
} from './scanner.js';
export { createDiskContext, createMemoryContext, buildContext } from './context.js';
export { loadConfig, validateConfig, ConfigError, CONFIG_FILE } from './config.js';
export { rules, allRuleMeta, getRuleMeta, docsUrl } from './rules/index.js';
export { probeLive, LiveError, type LiveOptions, type LiveResult } from './live/probe.js';
export { formatJson, formatPretty, formatSarif, FORMATS, type Format } from './reporters/index.js';
export { shouldFail, countBySeverity, sortFindings } from './severity.js';
export { VERSION } from './version.js';
export * from './types.js';
