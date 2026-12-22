# Season 2 staging — initial checkpoint

Baseline: 8f38c04d33c8115811cdb7e03c6dd32b636e63e9; production snapshot revision 96. Read-only inspection: 3 teams, 22 active player records, 2 verified administrators, 0 drafts, 1 archive, 0 scheduled games, 0 active pin rows at the time checked. No production writes or migrations.

M01: isolated deterministic scheduler with daily cap 3, occupied slots, holidays, repeat limits when explicitly supplied, balanced pair selection. Candidate integrated into existing weekly draw and manual entry screens on this branch only. Existing competition format not changed; maxMeetings is tested but not imposed as an unapproved real-season rule. Client checks do not replace server validation. PASS M01 1000 seeds each for 5 and 6 teams; 300 alternate team-count scenarios; 100 existing-game/holiday scenarios; 56200 assertions.

Remaining M01: server-side validation/concurrency, full browser regression, exact fairness review, and signed-off competition format. Do not publish this partial branch. P05 backup and independent restore not verified; no real data copied into repository. All other 40 requirements remain open. No season draft created or activated. Full mobile/laptop preview not yet generated.
