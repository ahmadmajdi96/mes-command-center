<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Line staffing is derived from active station assignments, so line views aggregate existing assignment records instead of storing a separate line-operator relation.
- Planning and Workforce are retired UI domains: remove their routes, sidebar/search entries and stale alert destinations, but preserve all database records, permissions, API handlers and shared order/product/recipe/assignment/skill/shift services because PMS execution still depends on them. Order evidence links use the retained generic trace record; MES operator IDs are not profile IDs, so operator names are not linked to profile records.
- Operator Console, mobile Operator App, HMI Runtime, Operator Apps and Step Templates are retired UI pages, including station subpages; preserve their shared execution/template/runtime services, data, permissions and API handlers because remaining production workflows use them.
- Master Data, ERP Contract, Maintenance & QA Portals, Integration Health, People & Access and Roles & Permissions are retired UI pages, including their generic record kinds; preserve master data, ERP/portal handlers, identities, roles and authorization enforcement because production and integrations still depend on them.
- Andon / Downtime, Plant Analytics, Tools, Telemetry, Inspection Plans, Nonconformance, Settings and Quality Holds are retired UI pages, including their details; preserve shared recording, metrics, quality/tool enforcement, configuration, permissions and API handlers because retained production workflows depend on them.
- Machines and Stations are retired UI pages, including their details; preserve shared machine/protocol/station services, data, permissions and API handlers because remaining production views and integrations still depend on them.

- Maintenance and QA live in external portals; this app only exchanges events via portal_events (outbox, DB triggers) and the HMAC-signed /api/public/portals/$connectionId endpoint — never build maintenance/QA workflows here.
- WIP split/merge/move are SECURITY DEFINER RPCs with in-function permission checks; material lot deduction happens in the consume_from_lot trigger so every consumption path enforces lot limits.
- Phase B quality rules live in the database: skill blocking (guard_operator_skills trigger), NC creation + routing-rule effects (inspection_after_insert trigger), product skip rules on release; step requirements match by step name (+ optional product) so no copying into order steps is needed.
- Detail pages for simple lists use one config-driven route (/record/$kind/$id, config in src/lib/record-kinds.ts) — why: one consistent detail view with back arrow, related records and history instead of 15 near-identical pages.
- Search palette (Ctrl+K) queries each table via the browser client so results respect RLS; notifications are created only by DB triggers via notify_users/notify_user (execute revoked from clients) — why: alerts can't be forged and never block production writes.
- SECURITY DEFINER helpers (permission checks, WIP move/split/merge) live in the non-exposed `private` schema with same-name SECURITY INVOKER wrappers in public — why: keeps them off the public API (linter 0029) while policies and rpc calls stay unchanged.
- Identity and access-catalog SELECT policies use self/active-role predicates with existing administrator helpers; plant hierarchy SELECT policies use active organization/global scopes — why: prevent unrelated accounts from enumerating personal and company data without breaking authorization resolution.
- Database access regressions replay both historical Supabase and Drizzle migrations in PGlite with hosted default grants; test-only historical station fixtures satisfy mock-device references — why: exercise real policies rather than mocked database responses.
- Sign-in goes through the signInWithLockout server function (counts failures in auth_login_attempts, service-role only) — why: lockout can't be bypassed from the browser.
- Active BOMs/routings are locked by DB triggers for signed-in users; changes go through new_master_version() drafts and activation needs recipes.publish — why: change control without blocking ERP sync (service role bypasses).
- Overdue approvals and missing downtime reasons are flagged in the UI from timestamps; an hourly pg_cron job (run_reminders) sends the alerts — why: cheap backstop instead of frequent polling.
- Technical documentation lives in a public /documentation route (no sign-in) with structured content in a browser-safe module and CDN screenshot pointers — why: shareable guide; it must never contain credentials or live data.
