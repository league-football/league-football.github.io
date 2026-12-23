# Season 2 read-only security review — 2026-12-23

**Scope:** metadata inspection of existing Supabase project `tzcmwolpvoygelavuxwz`. No production writes, permission changes, user-record reads, or destructive probes.

## Findings (not proof of exploitation)
- Existing security advisor reports 58 instances of `rls_enabled_no_policy` across private league schemas. These may intentionally be RPC-only private tables; do not add permissive policies as a blanket fix.
- Catalog scan shows SECURITY DEFINER functions callable by `anon` in: `public` (3), `league_contracts` (1), `league_gallery` (3), `league_insights` (3), `league_market` (1), `league_seasons` (2), `league_votes` (1). Counts are function signatures, not necessarily distinct logical APIs.
- SECURITY DEFINER functions callable by `authenticated` exist in several schemas. Verify per-function authorization, secure `search_path`, parameter validation, role ownership, data minimization, and effective schema exposure before changing grants.
- RLS enabled without policies is not automatically insecure; it often denies direct reads. Conversely, presence of RLS does not establish safety for SECURITY DEFINER RPC endpoints.
- The advisor's INFO findings and catalog grants alone cannot establish that an endpoint is exploitable.

## Required independent acceptance
1. Inspect exposed schema configuration, function definitions and grants without copying secrets into repository.
2. Run isolated unauthenticated, player, captain, referee and manager requests against a synthetic project; verify both positive and negative authorization.
3. Test two distinct manager identities with conflicting revisions, and one-manager approval.
4. Audit data returned to public UI, notifications, archives, assistant and gallery for private student details.
5. Verify backup restore into a separate project before any production migration.
6. Re-run security advisors and record resolved/open findings. Production authorization remains **unverified**.

Reference: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy

**Release gate: BLOCKED.** This report is an inventory, not completion of P01/P03/P04/P05.
