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

- Keep all Utsara app-internal data operations in TanStack server functions; use raw server routes only for external HTTP contracts, because the deployed runtime is TanStack Start.
- Keep public event and certificate pages outside the authenticated layout, while staff operations live under the integration-managed `_authenticated` layout, because public sharing and staff authorization have different caching and security needs.
- Treat certificate integrity as server-issued: the browser renders stored hashes but never receives signing secrets, because client-visible secrets cannot prove authenticity.
- Certificate publication access comes from src/lib/certificate-access.ts: issued credentials verify regardless of event visibility; verified holders may retrieve private issued copies, while unissued private rows stay hidden, because event publicity must not control credential validity.
- Store only minimal attendee roster fields offline and reconcile check-ins through authenticated server functions, because offline devices are not authoritative.
- Event co-hosts/sponsors (name, role, private logo ref) live in events.sponsors and the organization's main logo in organizations.logo_url; certificate layouts reference logos by storage ref so one upload feeds every event's design.
- Self-serve organizer onboarding creates a free_community organization plus org_admin role and staff contact via one server function (privileged insert), because organization INSERT RLS is platform-admin only.
- Certificate roles (participant_role, role_detail, certificate_enabled) live on participants; the role sentence comes from src/lib/participant-roles.ts so preview, download and batch print render identically.
- Each event's hub lives at /admin/hub/$eventId (Overview + Accounts computed from src/lib/event-report.ts); other staff pages accept ?eventId to open preselected, so one event context drives every tool.
- Abstracts live in event_abstracts and per-event call settings (incl. future souvenir config) in event_paper_settings, both reached only through src/lib/abstract.functions.ts with the admin client; badge rules sit in src/lib/abstract-rules.ts so the form, desk and server agree.
- The souvenir is published only from a frozen snapshot (event_paper_settings.souvenir_snapshot) made at Final Lock; already-charged abstract ids are kept so recompiles bill only new ones, and the A4 book/PDF is laid out in the browser by src/components/SouvenirBook.tsx so any script (Hindi etc.) prints correctly.
- Souvenir screen zoom scales each A4 page inside a matching-size wrapper using the available container width; PDF capture resets the page transform, so mobile fitting never changes pagination or export resolution.
- Team members join only through one-time invitation links (staff_invitations, hashed token) handled in src/lib/team.functions.ts; plan gating lives in src/lib/team-rules.ts so page and server agree.
- Abstract file reading is free-first: src/lib/legacy-hindi.ts (old Hindi fonts to Unicode) and src/lib/abstract-parse.ts run in the browser; AI is called only when the free reader is unsure and the event allows it, to keep wallet costs near zero.
- Organizer bank accounts live in organization_bank_accounts (many per org, one primary, soft-removed); each event picks one via event_payout_settings.payout_account_id, and money may be requested/recorded only for a verified account, because payouts must reach confirmed owners. Rules in src/lib/payout-ledger.ts.
- Every org gets one lifetime pilot event; beyond that, non-Pro/Enterprise orgs spend one organizations.paid_event_passes per new event (rules in src/lib/event-limits.ts), and a DB trigger blocks non-platform users from editing billing fields, because plans must not be bypassable via direct API writes.
- Certificates show participants.issued_org_name (frozen by trigger at first issue), falling back to the live name, so renaming an org never alters already-issued certificates.
- Fee payments confirm themselves: the pay page re-checks the participant's last Razorpay order, and /api/public/razorpay-webhook re-reads the order from Razorpay (body untrusted), because UPI payers often never return to the browser.
- Certificate previews preload decoded assets through a bounded browser cache and commit complete off-screen frames with stale-render cancellation, so download pages and the designer never expose partial certificates.
- Roster communication visibility uses the pure roster-actions rules and RosterCommunication component; server eligibility stays unchanged, so status-aware actions do not duplicate authorization or issuance logic.
- Tax invoices exist only for real Razorpay payments in wallet_transactions: a DB trigger assigns the financial-year invoice number and freezes the buyer snapshot (invoice_buyer); GST maths and seller details live in src/lib/invoice.ts and the A4 invoice prints from the browser, because invoice numbers must be gap-free and identical everywhere.
- Platform revenue maths (GST-inclusive split, IST months, gateway charges, commission) lives in src/lib/revenue.ts and is served only to platform admins by getRevenueReport, so the Revenue page and any future export agree.
- Certificate allowance usage is counted by src/lib/quota.server.ts (period rule in src/lib/quota.ts) and mirrored in the issue_certificate_with_credit DB function: per event for pay-per-event, per India-time month otherwise, so every screen and the issuing rule agree.
- Papers the organizer brings in (typed, Word/PDF, spreadsheet) and paper invites go through addPapersByStaff / sendPaperInvites in src/lib/abstract.functions.ts; column, duplicate and invite rules sit in src/lib/abstract-import.ts and file reading in src/lib/abstract-file.ts, so the public form, the organizer dialogs and the server agree.
- Event setup reads brochures/web pages via extractEventFromFlyer; prompt, clean-up, URL safety and page parsing live in src/lib/event-intake.ts; only empty fields are filled, so AI output never overwrites the organizer. Page pictures are matched by number and copied to private storage after a signature check, never hot-linked.
- EventEditor holds a new event's paper-call draft; saved events get PaperSettingsSection from the page, since importing PapersPanel there is circular.
- The public event page lists fees via publicFeeRows (src/lib/event-fees.ts), so shown amounts match what is charged.
- AI service failures use the shared ai-service rules and null-organization audit records; only platform-authorized server functions read diagnostics, so organizer allocations never expose platform funding or configuration. Service status reflects observed calls, never an inferred master credit balance.
- The certificate designer writes co-hosts/sponsors through saveEventPartners (events.sponsors) and signatures through saveOrgSignatories, and drops unsaved signatory names with keepSavedSignatures in src/lib/certificate-template.ts, because Settings and the designer must share one list.
- How many languages the app offers comes only from MAX_LANGUAGES and resolveLanguages (src/lib/languages.ts); older longer saved lists are trimmed on read, never rewritten, so stored descriptions stay intact.
- Certificate Save, Lock and Unlock synchronize the event template query cache after a successful save and invalidate without active refetch; this prevents stale locks on tab returns without overwriting unsaved design changes.
- SouvenirStudio sections use the shared Fold with a locked fieldset inside, so settings-style headings stay consistent without changing editing permissions.
- My account section colours come only from the --tone-* tokens (src/styles.css) through TONE in the dashboard route, and row extras go through its RowMenu, so the jump tabs, section heads and cards never drift apart.
- The event page is rendered only by EventPageView (src/components/EventPageView.tsx) from buildEventPage (src/lib/cergema.functions.ts); visitors reach it through the published-only getPublicEvent and the team through getEventPreview (rule in src/lib/event-preview.ts), so a preview can never differ from the published page and a draft never leaks.
- Event money lives in event_money_entries (typed income and expenses, server only) and is reached only through src/lib/event-finance.functions.ts; totals, categories, who may manage it and the CSV come only from src/lib/event-finance.ts, so the Finance tab, the report and the sheet always agree. Participant fees are read from participants and never copied in.
- A credit charge names its event through wallet_transactions.event_id: adjust_wallet takes an optional _event, and certificate charges are filled in by a DB trigger; credits are shown beside an event's balance, never inside it, because the wallet was paid for earlier.
