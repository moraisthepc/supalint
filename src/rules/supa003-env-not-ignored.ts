import type { RawFinding, Rule } from '../types.js';
import { isEnvFile, isEnvTemplate } from './helpers.js';

export const supa003: Rule = {
  id: 'SUPA003',
  title: '.env file not ignored by git',
  category: 'secrets',
  severity: 'high',
  description:
    'Environment files usually contain database passwords, the Supabase service role key and payment provider secrets. If .gitignore does not cover them, one `git add .` is enough to publish them.',
  fix: 'Add `.env*` to .gitignore (keep `!.env.example` if you commit a template). If the file was already committed, remove it with `git rm --cached <file>` and rotate every secret it contained.',
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const file of ctx.files) {
      if (!isEnvFile(file) || isEnvTemplate(file)) continue;
      if (ctx.isGitTracked(file)) {
        findings.push({
          file,
          line: 1,
          severity: 'critical',
          message: `${file} is tracked by git. Ignoring it now does not remove it from the index or history.`,
          fix: 'Stop tracking the file with `git rm --cached -- <file>`, add it to .gitignore, and commit the removal. Rotate every secret it contained if it was committed or shared; removing it does not erase git history.',
        });
        continue;
      }
      if (ctx.isGitIgnored(file)) continue;
      findings.push({
        file,
        line: 1,
        message: `${file} is not covered by any .gitignore and can be committed by accident.`,
      });
    }
    return findings;
  },
};
