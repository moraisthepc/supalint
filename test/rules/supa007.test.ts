import { describe, expect, it } from 'vitest';
import { check, migration } from '../helpers.js';

describe('SUPA007 public storage bucket', () => {
  it('flags buckets inserted with public = true', () => {
    const findings = check(
      'SUPA007',
      migration("insert into storage.buckets (id, name, public) values ('docs', 'docs', true);"),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain('"docs"');
    expect(findings[0]?.severity).toBe('medium');
  });

  it('checks every row of a multi-row insert', () => {
    const findings = check(
      'SUPA007',
      migration(
        "insert into storage.buckets (id, public, name) values\n  ('avatars', false, 'avatars'),\n  ('kyc', TRUE, 'kyc')\non conflict (id) do nothing;",
      ),
    );
    expect(findings.map((f) => f.message)).toEqual([expect.stringContaining('"kyc"')]);
  });

  it('flags update storage.buckets set public = true', () => {
    expect(
      check('SUPA007', migration("update storage.buckets set public = true where id = 'docs';")),
    ).toHaveLength(1);
  });

  it('does not flag private buckets or buckets without a public column', () => {
    expect(
      check(
        'SUPA007',
        migration(
          "insert into storage.buckets (id, name, public) values ('a', 'a', false);\ninsert into storage.buckets (id, name) values ('b', 'b');\nupdate storage.buckets set public = false;",
        ),
      ),
    ).toEqual([]);
  });

  it('does not get confused by commas inside values', () => {
    expect(
      check(
        'SUPA007',
        migration(
          "insert into storage.buckets (id, name, allowed_mime_types, public) values ('a', 'a', array['image/png', 'image/jpeg'], false);",
        ),
      ),
    ).toEqual([]);
  });
});
