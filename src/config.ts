import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SEVERITIES, type Severity, type SupalintConfig } from './types.js';

export const CONFIG_FILE = 'supalint.config.json';

export class ConfigError extends Error {}

/**
 * Loads `supalint.config.json` from the scanned root (or an explicit path).
 * Returns an empty config when no file exists and none was requested.
 */
export function loadConfig(root: string, explicitPath?: string): SupalintConfig {
  const path = explicitPath ? resolve(explicitPath) : resolve(root, CONFIG_FILE);
  if (!existsSync(path)) {
    if (explicitPath) throw new ConfigError(`Config file not found: ${path}`);
    return {};
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new ConfigError(`Could not parse ${path}: ${(err as Error).message}`);
  }
  return validateConfig(raw, path);
}

export function validateConfig(raw: unknown, source = CONFIG_FILE): SupalintConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ConfigError(`${source} must contain a JSON object.`);
  }
  const obj = raw as Record<string, unknown>;
  const known = new Set(['$schema', 'ignoreRules', 'ignorePaths', 'severity', 'failOn']);
  for (const key of Object.keys(obj)) {
    if (!known.has(key)) throw new ConfigError(`${source}: unknown option "${key}".`);
  }
  const config: SupalintConfig = {};
  if (obj.ignoreRules !== undefined)
    config.ignoreRules = stringArray(obj.ignoreRules, 'ignoreRules', source);
  if (obj.ignorePaths !== undefined)
    config.ignorePaths = stringArray(obj.ignorePaths, 'ignorePaths', source);
  if (obj.severity !== undefined) {
    if (!obj.severity || typeof obj.severity !== 'object' || Array.isArray(obj.severity)) {
      throw new ConfigError(`${source}: "severity" must be an object like { "SUPA008": "low" }.`);
    }
    config.severity = {};
    for (const [rule, sev] of Object.entries(obj.severity)) {
      if (!isSeverity(sev)) {
        throw new ConfigError(
          `${source}: severity for ${rule} must be one of ${SEVERITIES.join(', ')}.`,
        );
      }
      config.severity[rule] = sev;
    }
  }
  if (obj.failOn !== undefined) {
    if (obj.failOn !== 'none' && !isSeverity(obj.failOn)) {
      throw new ConfigError(`${source}: "failOn" must be one of ${SEVERITIES.join(', ')}, none.`);
    }
    config.failOn = obj.failOn;
  }
  return config;
}

export function isSeverity(value: unknown): value is Severity {
  return typeof value === 'string' && (SEVERITIES as readonly string[]).includes(value);
}

function stringArray(value: unknown, name: string, source: string): string[] {
  if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) {
    throw new ConfigError(`${source}: "${name}" must be an array of strings.`);
  }
  return value;
}
