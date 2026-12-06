# League Next | نسخه آزمایشی

This branch is not a production deployment. It retains the current site's route handlers, server calls, database, data files, authorization and account app. New hubs link to existing views. No real credentials or writes are used by the browser QA. The visual preview screenshots are from the anonymous, read-only browser session, not a second league database.

## Changes
- Seven dedicated hub pages, direct hash routes for existing subviews, desktop and mobile navigation, breadcrumb history.
- Shared navy/blue design system, consistent semantic status colors, SVG line icons, light/dark theme including account/survey/archive.
- Real data counts when the existing anonymous snapshot provides them; unavailable information is marked unavailable.
- Free-agent entry is explicitly a filter for published players without a recorded active seasonal contract; it does not assert free-agent status or modify eligibility.
- Actual server timestamp only when supplied; otherwise clearly labeled last successful data receipt.
- Short compositor motion with the existing weekly Duo interaction, initial loading/error UI, simultaneous-read deduplication (no persistent data cache).

## Review
Inspect Actions for test results and downloadable screenshots. The branch ZIP is source code, not a live preview URL. A local development server can render the site, but this code still references the official backend: **do not sign in or submit any data from an unapproved local/experimental environment**. The QA intercepts all writes and uses only anonymous allowlisted read RPCs. The main branch remains untouched.
