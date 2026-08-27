# LUNA MANAGEMENT — Final Handoff

## Included
- External payments with owner-only recording and notes
- Payment receipts as PDF
- Excel/XML report export and PDF reports with diagonal LUNA MANAGEMENT watermark
- Membership-wise paid/pending report calculation
- Operations workspace: expenses, check-in/check-out, seats, activity log
- Dashboard quick link to daily operations
- Mobile navigation includes Operations

## Supabase
The current Phase 6 migration remains idempotent. A new Phase 7 migration is included:

- `supabase/phase7-business-operations.sql`
- `supabase/FINAL_SETUP.sql` (Phase 6 + Phase 7 combined for future client installs)

If Phase 6 has already been run on the current database, only run `phase7-business-operations.sql` now.
For a fresh client database, run `FINAL_SETUP.sql` after the existing base migrations.

## Local run
```cmd
npm install
npm run dev
```

## Export note
The Excel export is Excel-compatible XML (`.xls`) so it works without adding a heavy browser spreadsheet dependency. PDF exports include a light diagonal `LUNA MANAGEMENT` watermark and page footer.
