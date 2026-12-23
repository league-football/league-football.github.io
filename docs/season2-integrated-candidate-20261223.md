# Season 2 integrated candidate — 2026-12-23

Baseline preview `ddde40d2202dc42ef0e2d395670f306d37a76303`; production baseline `8f38c04d33c8115811cdb7e03c6dd32b636e63e9`. The 41 requirements remain governed by the approved dossier, with independent verification before release. This is a staged candidate, not deployment approval or a live-season activation certificate. All validation data is synthetic; no production writes, private student data export, migration, or main branch publication occurred.

## Candidate implementation and evidence by ID

| ID | Candidate work and evidence | Remaining release requirement |
|---|---|---|
| S01 | Private draft registry, explicit readiness policies, certified activation, CAS and manager UI; core PG and full page viewport tests | Verified production schema, real policy and backup/role adapter certificate |
| S02 | Stable team IDs and 5/6 team browser scenarios; normalized stats/schedule mappings | Legacy transfer/contract/operation route regression on real isolated environment |
| S03 | Roster uniqueness, captain selection, linked-account adapter with private mapping history tested in integrated 5/6 scenarios | Actual captain choices and verified account mappings |
| S04 | Season-qualified normalized records, separate archival views and guards | Real legacy historical migration/import verification |
| S05 | Official honors and normalized immutable archive adapter, integrated PG scenarios | Authoritative historic record verification; approved awards after season |
| S06 | Initial immutable budget/points ledger and explicit approved policy | Current-budget/contract transfer ledger adapter, production compatibility |
| S07 | Authoritative pointer/read adapter, official status, legacy-write guard | All legacy modules must fully consume new scope, role mapping verification |
| M01 | 56,205 scheduler assertions, normalized atomic seeded draw, CAS/revision and day/slot policy | Actual school policy input, concurrent live API and performance |
| M02 | Match detail route on real isolated UI with safe explicit projection | Complete approved public details and authenticated workflow review |
| M03 | Live score/review states, assigned referee only and optimistic revisions | Real server authorization and mobile operational review |
| M04 | Referee eligibility/own-team/overlap protections and suggestion UI | Actual accounts, suspensions and assignments integration |
| M05 | Bulk holiday preview, atomic compare-and-swap mutation, historical preservation | Live independent manager tests |
| M06 | Authoritative approved standings and score correction ledger, normalized UI read adapter | Approved ranking rules and end-to-end correction/legacy API regression |
| M07 | Private reports, scorer validation, assigned referee and manager review, CAS | Player cards/appearance/lineup linkage and real role sessions |
| M08 | Persisted seeded bracket, exact byes, atomic progression, reviewed aggregate and penalty results; 5/6 team full PG champion and browser controls | Existing historical cup migration and real manager/rule acceptance |
| A01 | Account role projection, safe contract and player UI | Actual normalized match/role adapter and account testing |
| A02 | Captain-scoped role summary and mapping history; no privilege broadening | Normalized attendance/lineups and approved contract exception policy |
| A03 | Referee scope and match operations UI | New normalized private reports/legacy account linkage |
| A04 | Manager summary, queues, policy CAS and private appeal workflow | Real distinct manager session UI and production authorization |
| A05 | Server-day effective contract expiry, explicit missing/closed status | Production contract carryover rules and dates |
| A06 | Ordinary role-based contract views; frontend removes hardcoded privilege decision | Preserve approved existing 8/2 special policy until explicitly decided for new season |
| A07 | Explicit warning-days settings and per-viewer stable alert read receipts | Approval of threshold and end-to-end device/notice integration |
| A08 | Private appeals, role and optimistic decision/review history | Normalized match appeal relationship and correction workflow |
| T01 | Dedicated statistics center and coverage indicators | Authoritative assists/appearances and complete historical records |
| T02 | Stable season-filtered team/player comparison UI | Real data coverage and privacy review |
| T03 | Recent official result form projection | Full historical import and verified results |
| T04 | Manager weekly award draft, CAS, approval history | Explicit week and position rules, actual eligibility |
| T05 | Team profile using official statistics and public roster only | Verified current budget, real roster and fixtures |
| T06 | Season-aware assistant and private own-contract scope | Test on actual connected account contexts and historical dataset |
| U01 | Official-status dashboard, next fixture, table and links | Live manager and real-device review |
| U02 | Canonical existing pin/news model, dedupe and existing behavior | Real news delivery and production compatibility |
| U03 | Account preferences/server-synced receipts and scoped private alerts | Unify duplicate alert sources and actual opt-in delivery test |
| U04 | Real UI Chromium 320/390/768/1440, six roles, no overflows in tested cases | iPhone Safari / Android Chrome / full touch-device verification |
| U05 | Lazy-load management modules, share verified season read, one stylesheet, request dedupe, deterministic minified runtime bundle | Re-measure controlled baseline; no speed claim until proven |
| U06 | Verified server time/status, closed/paused/unknown hide current-only display | Real status mutation and two-manager independent tests |
| P01 | Separate fixture identities and SET ROLE against disposable PG, actual UI mock roles | Separate actual authenticated Supabase identities/roles |
| P02 | Database CAS, stale role, manager identity/fixture cases, original PG parallel script | Real two-manager API concurrency against full staging schema |
| P03 | Read-only catalog/advisor check, safe allowlists, active session check and grants | All real exposed RPCs and RLS audited in full staging; password protection decision |
| P04 | Public/cache/assistant/report/appeal field protection and privacy fixture tests | Review real legacy public free-text/image permissions and separate actual role API |
| P05 | Independent disposable database restore of state/ledger/history/ACL | Secure production-compatible backup and separate restore without exposing student records |
| P06 | Integrated disposable 5/6 season core, official match, table, stats, honor, archive | Entire real isolated stack: account, contract, attendance, appeals, notices, actual devices |

**Release status: BLOCKED. None of the 41 items is certified against every production release criterion yet.** The candidate is considerably more complete than the prior isolated modules, but the successful fixture tests do not certify actual production authorization, a backup of the existing data, approved sporting choices or real manager sign-off.

## Deployment dependencies, no execution authorized until verified

Proposals are ordered by dependency rather than filename: existing base schema; 005 draft proposal (legacy draft config); normalized core; match operations; cup bracket and normalized archive/captain adapter; statistics; account and notice proposals; public privacy proposal. Install only in a separate test environment first. Never run these SQL files blindly on real data. The production database catalog checked read-only confirms legacy snapshot, audit, archives, captain mappings, player bindings, contracts and operations table field names; actual schema/RPC behavior and all grants require separate validation. The last advisor inventory had 58 informational RLS-without-policy entries, 3 public and 12 authenticated definer function warnings, and one leaked-password-protection warning. These are review items, not automatically exploitable flaws. No real API role probe or data write was performed.

## Verification

The integrated workflow runs unit assertions, synthetic PostgreSQL role and lifecycle tests, and Chromium actual-entry-point isolated browser tests. Tests must run on the exact candidate SHA. Before production: secure backup restore on a separate environment, independent authorized actual-role acceptance, 41-item pass matrix, production rollback plan, exact verified mobile/desktop preview and final live manager review. No release certificate may be fabricated from mock data, fixture results or client flags.
