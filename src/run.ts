import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Command, InvalidArgumentError, Option } from 'commander';
import pc from 'picocolors';
import { ConfigError, isSeverity, loadConfig } from './config.js';
import { LiveError } from './live/probe.js';
import { FORMATS, formatJson, formatPretty, formatSarif, type Format } from './reporters/index.js';
import { allRuleMeta, docsUrl } from './rules/index.js';
import { scan } from './scanner.js';
import { countBySeverity, shouldFail } from './severity.js';
import { SEVERITIES, type Severity } from './types.js';
import { splitLines } from './utils/text.js';
import { VERSION } from './version.js';

export interface Io {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const defaultIo: Io = {
  stdout: (t) => process.stdout.write(t),
  stderr: (t) => process.stderr.write(t),
};

interface CliOptions {
  format: Format;
  output?: string;
  failOn?: Severity | 'none';
  config?: string;
  ignoreRules?: string[];
  live?: boolean;
  url?: string;
  anonKey?: string;
  tables?: string[];
  color: boolean;
  listRules?: boolean;
}

const list = (value: string): string[] =>
  value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

function parseFailOn(value: string): Severity | 'none' {
  if (value === 'none' || isSeverity(value)) return value;
  throw new InvalidArgumentError(`Expected one of ${[...SEVERITIES, 'none'].join(', ')}.`);
}

const LIVE_NOTICE =
  'Live mode sends read-only requests to your Supabase API using only the anon key, exactly like an anonymous visitor.\n' +
  'Only run it against projects you own or are explicitly authorized to test.';

/** Runs the CLI and returns the exit code: 0 = ok, 1 = findings at/above --fail-on, 2 = error. */
export async function main(argv: string[], io: Io = defaultIo): Promise<number> {
  const program = new Command()
    .name('supalint')
    .description(
      'Security linter for Supabase + Next.js projects: finds leaked service keys, tables without RLS, permissive policies, unauthenticated API routes and missing security headers.',
    )
    .version(VERSION, '-v, --version')
    .argument('[path]', 'project directory to scan', '.')
    .addOption(
      new Option('-f, --format <format>', 'output format').choices(FORMATS).default('pretty'),
    )
    .option('-o, --output <file>', 'write the report to a file instead of stdout')
    .option(
      '--fail-on <severity>',
      'exit with code 1 when a finding is at or above this severity: critical, high, medium, low, none (default: "high")',
      parseFailOn,
    )
    .option('-c, --config <file>', 'path to a config file (default: ./supalint.config.json)')
    .option('--ignore-rules <ids>', 'comma-separated rule IDs to skip, e.g. SUPA008,SUPA009', list)
    .option(
      '--live',
      'also probe the live Supabase API with the anon key (only for projects you own)',
    )
    .option('--url <url>', 'Supabase project URL for --live, e.g. https://xyz.supabase.co')
    .option('--anon-key <key>', 'anon / publishable key for --live (never the service role key)')
    .option(
      '--tables <names>',
      'comma-separated tables to probe with --live (default: auto-detect)',
      list,
    )
    .option('--no-color', 'disable colors')
    .option('--list-rules', 'print every rule and exit')
    .exitOverride()
    .configureOutput({ writeOut: io.stdout, writeErr: io.stderr })
    .showHelpAfterError('(run supalint --help for usage)')
    .addHelpText(
      'after',
      `
Examples:
  $ npx supalint                              scan the current directory
  $ npx supalint ./my-app --fail-on critical  only fail CI on critical findings
  $ npx supalint --format sarif -o supalint.sarif
  $ npx supalint --live --url https://xyz.supabase.co --anon-key eyJ...

Docs: https://github.com/moraisthepc/supalint`,
    );

  try {
    program.parse(argv);
  } catch (err) {
    const code = (err as { exitCode?: number }).exitCode;
    return code === 0 ? 0 : 2;
  }

  const opts = program.opts<CliOptions>();
  const target = program.args[0] ?? '.';
  const color = opts.color && !opts.output && opts.format === 'pretty' && pc.isColorSupported;
  const c = pc.createColors(opts.color && pc.isColorSupported);

  if (opts.listRules) {
    for (const rule of allRuleMeta) {
      io.stdout(
        `${c.bold(rule.id)}  ${rule.severity.padEnd(8)}  ${rule.title}\n          ${c.dim(docsUrl(rule.id))}\n`,
      );
    }
    return 0;
  }

  try {
    const config = loadConfig(target, opts.config);
    if (opts.ignoreRules) config.ignoreRules = [...(config.ignoreRules ?? []), ...opts.ignoreRules];
    const failOn = opts.failOn ?? config.failOn ?? 'high';

    let live;
    if (opts.live) {
      if (!opts.url || !opts.anonKey) {
        io.stderr(c.red('--live needs both --url and --anon-key.\n'));
        return 2;
      }
      io.stderr(c.yellow(`⚠ ${LIVE_NOTICE}\n\n`));
      live = { url: opts.url, anonKey: opts.anonKey, tables: opts.tables };
    } else if (opts.url || opts.anonKey) {
      io.stderr(c.yellow('--url and --anon-key are only used together with --live.\n'));
    }

    const result = await scan(target, { config, live });

    let report: string;
    if (opts.format === 'json') report = formatJson(result, VERSION);
    else if (opts.format === 'sarif')
      report = formatSarif(result, VERSION, { baseDir: process.cwd() });
    else {
      const fileCache = new Map<string, string[]>();
      report = formatPretty(result, {
        color,
        readLine: (file, line) => {
          let lines = fileCache.get(file);
          if (!lines) {
            lines = splitLines(readFileSync(join(result.root, file), 'utf8'));
            fileCache.set(file, lines);
          }
          return lines[line - 1];
        },
      });
    }

    if (opts.output) {
      writeFileSync(opts.output, report);
      const counts = countBySeverity(result.findings);
      io.stderr(
        `supalint: ${result.findings.length} finding(s) ` +
          `(${SEVERITIES.map((s) => `${counts[s]} ${s}`).join(', ')}) written to ${opts.output}\n`,
      );
    } else {
      io.stdout(report);
    }

    return shouldFail(result.findings, failOn) ? 1 : 0;
  } catch (err) {
    if (err instanceof ConfigError || err instanceof LiveError) {
      io.stderr(c.red(`supalint: ${err.message}\n`));
      return 2;
    }
    io.stderr(c.red(`supalint crashed: ${(err as Error).stack ?? String(err)}\n`));
    io.stderr('Please report this at https://github.com/moraisthepc/supalint/issues\n');
    return 2;
  }
}
