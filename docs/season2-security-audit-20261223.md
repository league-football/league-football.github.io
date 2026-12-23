# Season 2 security audit — read-only snapshot, 2026-12-23

**Scope:** Supabase project `tzcmwolpvoygelavuxwz`. No schema, auth settings, RLS policy, grants, production data or secret changed. This is a risk inventory, **not** a penetration test or security clearance.

## Observed advisory findings
- **3 WARN:** `anon` may execute SECURITY DEFINER RPCs in public: `get_league`, `league_calls_feed`, `league_survey_status`. These may be intentionally public read APIs; review the returned field allowlist, role checks and ownership before revoking.
- **12 WARN:** authenticated-executable SECURITY DEFINER RPCs in public, including `save_league`, `league_account_manage_v1`, `league_player_enroll_admin`, `league_calls_publish`, and survey administration functions. Execute permission does not alone prove privilege escalation; examine each function body and test with independent accounts.
- **58 INFO:** tables with RLS enabled but no policies, mostly in private league schemas. This can be intentional when access is exclusively through guarded RPCs; do not blindly create broad policies.
- **1 WARN:** leaked-password protection not enabled. Evaluate Auth setting in dashboard.
- Read-only catalog query confirmed several private-schema SECURITY DEFINER functions are executable by authenticated or anon roles; schema API exposure and actual permission checks must be verified before classifying exploitability.

## Release blockers / next verification
1. Inspect `pg_get_functiondef` for the exposed RPCs and prove each uses trusted `app_metadata`, server-side identity/ownership, fixed search path and explicit action allowlist.
2. Run isolated unauthenticated, player, captain, referee and two distinct manager account tests against a **staging clone**, including negative API requests. Do not impersonate production student accounts.
3. Inspect production storage buckets, policies, public archive payloads and notice/assistant projections for private student data.
4. Configure password protection only with explicit production change approval and a documented rollback.
5. Produce encrypted private backup and verify a full restore in a separate project before any production migration.
6. Re-run security advisors and document remaining accepted risks.

**Disposition:** P01/P02/P03/P04/P05/P06 are not accepted; release blocked.
**References:**
- https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
