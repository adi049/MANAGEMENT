-- READ-ONLY diagnostic. Do not modify storage policies.
-- Run only if member photo upload still fails after the current frontend build.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'member-photos';

select schemaname, tablename, policyname, cmd, qual, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname in (
    'Users can view member photos',
    'Users can upload member photos',
    'Users can update member photos',
    'Users can delete member photos'
  )
order by cmd, policyname;
