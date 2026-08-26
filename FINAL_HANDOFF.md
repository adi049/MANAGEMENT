# LUNA MANAGEMENT — Final Handoff

## Implementation status

The repository is complete for the currently defined Phase 1–5 product scope in `README.md`.

### Included
- Phase 1 auth, setup, protected routing and app shell
- Phase 2 members, memberships, payments, profile/edit, photos and deactivation
- Phase 3 plans, payments and live dashboard
- Phase 4 notifications, expiry management and backend-only notification generation
- Phase 5 retention, archive/restore/reactivate and owner-gated permanent deletion
- Desktop/browser camera capture with native picker fallback
- Private member-photo Storage integration and post-delete photo cleanup
- Dashboard active-member status hardening
- Inactive-member filtering in expiry/notification flows
- Exact instant-based retention countdown matching the backend eligibility predicate
- RLS/ownership-aware service and RPC integration

## Final source fixes in this handoff

1. `src/services/photos.service.ts`
   - Corrected Supabase Storage `statusCode` comparisons to string values (`'401'`, `'403'`, `'413'`).
   - This removes the three TypeScript TS2367 build errors.

2. `src/pages/archive/ArchivePage.tsx`
   - Captures the pending lifecycle action before clearing state.
   - Prevents the success toast from reading a cleared action and showing the wrong message.

## Verification

- `npx tsc -b --pretty false` passes with no TypeScript diagnostics in the final source tree.
- The Vite production build was previously verified successfully on the project environment (`1680 modules transformed`, build completed successfully). The container used for packaging does not contain Rollup's Linux optional native package, so a second container-side Vite build is not treated as a source failure.

## Database note

Database migrations and owner-run SQL are included under `supabase/`. They are not executed by this package process. The live Supabase project must be verified separately for the final Phase 5 end-to-end pass (especially retention-expiry eligibility, owner-only permanent deletion, cascade behavior and Storage cleanup).

No service-role key or `.env.local` is included in this handoff.

## Settings completion

The Settings route is now functional rather than a placeholder. It includes:
- owner-only business profile editing
- owner-only inactive-member retention-day editing
- Supabase Auth password change
- signed-in account display
- per-device reduced-motion preference

Apply `supabase/phase5-settings.sql` once in the Supabase SQL Editor before using the business-profile save action. The RPC re-checks the caller's owner role and target business ID server-side.
