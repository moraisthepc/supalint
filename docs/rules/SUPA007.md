# SUPA007: Public storage bucket

| Severity | Category |
| -------- | -------- |
| medium   | database |

## What it detects

`insert into storage.buckets (...) values (...)` where the `public` column is `true` (every row of a multi-row insert is checked), and `update storage.buckets set public = true`.

## Why it matters

Objects in a public bucket are served from `/storage/v1/object/public/<bucket>/<path>` with no authentication and **no RLS check**. Anyone with the URL can download the file, and URLs end up in logs, emails and browser history. That is fine for avatars and marketing images, and a data leak for invoices, contracts, ID documents and anything users upload.

## Vulnerable

```sql
insert into storage.buckets (id, name, public) values ('contracts', 'contracts', true);
```

## Fixed

```sql
insert into storage.buckets (id, name, public) values ('contracts', 'contracts', false);

create policy "Users read their own contracts"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'contracts' and (storage.foldername(name))[1] = (select auth.uid())::text);
```

Serve files with `supabase.storage.from('contracts').createSignedUrl(path, 60)`.

## False positives

Intentionally public buckets (avatars, product images) can be silenced with `-- supalint-ignore SUPA007` on the line above the insert.

## References

- [Supabase Storage: Public and private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals)
- [Supabase Storage: Access control](https://supabase.com/docs/guides/storage/security/access-control)
