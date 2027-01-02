# Utsara roadmap

- [x] Feedback #21: balance homepage Features in event-flow order (registration, team, sign-in; gate entry and designer; certificates, languages and verification). Existing headline, card copy and layout unchanged. No automated/browser checks (owner requests changes only).

- [x] Feedback #37: organization Wallet shows Added / Used totals over all entries, All · Added · Used · Plans filters, clear labels, rupee amount for plan purchases and Load more. SuperAdmin All wallets unchanged.
- [ ] Verify #37 on screen and run its rule tests (waiting for owner permission).

- [x] Preserve cancelled paid registrations atomically and show a private, paged Refund due list in event Accounts (name, contact, fee, convenience fee, Payment ID and dates); retain original collected money in payouts.
- [ ] Verify cancelled-payment preservation and Refund due screens (owner chose code changes only; no automated/browser checks or test data permitted).

- [x] Feedback #31: organizer chooses who pays the online charge (from the fee, or participant on top as Online convenience fee), with live amounts; pay page, My account, reminder email, payouts and revenue follow it. Existing paid events stay "organizer pays" (owner confirmed).
- [x] Verify #31 fee calculations and screens with owner permission: 52 focused tests passed; both organizer choices saved on a temporary event, public pay totals checked on desktop and phone, no horizontal overflow. No checkout opened or real payment made; temporary records removed.
- [x] Convenience fee refund rule (participant cancels: not refunded; event cancelled: organizer refunds everything) shown in Terms, before payment, in event settings and when cancelling. Not checked on screen or by tests (owner permission needed).
- [ ] Verify #31 with one real small payment (waiting for separate owner permission; this check authorized no real charge).

- [x] Add public Privacy Policy and Terms of Service pages, footer and sitemap links, help@utsara.com contact and invoice email, managed-email sender and default reply address. Preserve legacy Brevo senders pending verification there; their Reply-To is help@utsara.com. Purchase and sign-in eligibility unchanged. Automatic compilation passed; no browser tests, test mail or data created.
- [x] Change current support/legal/invoice contact and email default Reply-To to help@mangalhands.com; managed system sender Utsara <noreply@utsara.com>. Keep legacy Brevo sender and explicit reply overrides unchanged.
- [ ] Verify incoming mail at help@mangalhands.com and actual email delivery (waiting for owner permission/access); no mailbox setup or test mail performed.

- [x] Configure utsara.com email scaffolds, brand account email templates as Utsara, install managed email packages and keep signed/API-key protected email endpoints reachable. Existing Brevo app emails remain unchanged.
- [ ] Activate utsara.com account email sending after domain verification and publishing; actual delivery/browser checks need owner permission.

- [x] Simplify voice entry: remove language selection, inset the mic in event ideas and Certificate Lite titles, show a concise typing/speaking hint and live listening text; use browser-default recognition without promising automatic multilingual detection. No additional libraries or changes to planning/saving.

- [x] Add lightweight Hindi/English microphone input to new-event AI ideas and Certificate Lite titles, preserving typed text, length limits and existing explicit planning/saving. Browser speech service only; no new library or app audio upload.
- [ ] Verify voice input on supported phones and permission-denied browsers (blocked: owner's prior permission required for browser checks/tests; no checks or test data created).

- [x] Merge pricing's separate Certificate Lite banner into the first “Free · Certificate Lite” card; align comparison and finder, preserving the Free selection key, existing prices, allowances and billing. No automated tests, browser checks or test data run (prior permission required).

- [x] Apply Certificate Lite naming in creation and hub/settings; clarify monthly allowance then credits versus Full Event Pass on pricing, comparison and plan finder. Prices and billing unchanged; automatic compilation passed. No automated tests, browser checks or test data created (permission required).

- [x] Optional guardian name in manual/CSV intake and editing; reuse institution/designation in automatic certificate composition across designer, print, download and verification; preserve older designs and protect issued personal values.
- [ ] Verify guardian intake and certificate composition (blocked: prior permission required for tests/browser checks; none authorized).

- [x] Certificates-only setup: clear purpose, certificate title, local-today issue date and optional validity; share fields with Settings and synchronize designer, print/download and verification without changing full-event dates or legacy certificates. Metadata edits are protected after issuance; missing validity means no expiry specified. Automatic compilation passed; requested tests and screen checks not run.
- [x] Plan optional personal certificate fields for the next step: choose batch-wide fields once (course/activity, period) and per-person fields in People (guardian name, internal registration number, rank/category/level, grade/score); reuse existing name, organization, role and certificate ID rather than duplicate them. Support manual/Excel entry and a designer field picker, optional private photo only if explicitly enabled, and explicit print/public visibility. Do not collect national IDs by default; keep issued values protected. No custom fields implemented in this step.
- [ ] Verify new certificate setup end-to-end (blocked: owner explicitly declined automated tests and browser checks on 2026-12-13; no test users or records permitted).

- [x] Highlight the +New Full event choice with a soft brand tint, subtle border and All-in-one label; clarify online fee collection and optional souvenir/abstract book in English. Creation, pricing and permissions unchanged; no tests, browser checks or test data run (prior permission required).

- [x] Restore repeat Event Pass purchases in the shared plan dialog for Pay-per-Event organizations; select Event Pass by default, clarify purchase/success wording, preserve Pro renewal, admin-set prices and existing payment processing. No automated tests, browser checks or payment/test data created (prior permission required).

- [x] Clarify +New choices in English with short purpose lines, descriptions, suitable program examples and pass/credit notes; keep all selection and creation behavior unchanged. No automated tests, browser checks or test data run (prior permission required).

- [x] Speed improvements — step 1: preload linked pages on intent with a 50 ms delay; keep TanStack Query responsible for data freshness. No automated tests, browser checks or test data run (owner requires prior permission); actual speed not measured.
- [x] Speed step 2: generated worker caches versioned same-origin assets first; only public home HTML uses network-first, private/API responses never cached. Remove legacy catch-all cache and refuse registration in dev/preview/iframes or with sw=off. No automated tests, browser checks or test data run; published/offline behavior not measured.
- [x] Speed step 3: hub tools (roster, designer, settings, signatures, papers, gate, payouts) load on demand through lazyPanel and are warmed 2.5 s after the hub opens. No automated tests or browser checks run; load time not measured.
- [x] Speed step 4: default cover picture served as WebP in two sizes (41 KB large, 17 KB small for cards) instead of a 225 KB JPEG; the old JPEG stays on the CDN because the published site still uses it until the next publish. No browser checks run.
- [x] Speed step 5: My account event counts come from the event_participant_counts database function (server-only) instead of downloading every participant row; this also removes the old 1,000-row undercount. No automated tests or browser checks run.
- [x] Speed step 6: text fonts are preloaded and applied by a small head script, so the page paints in system fonts first and swaps when fonts arrive. No browser checks run; first-paint time not measured.

- [x] Certificate-only simplicity — phase 1: optional organizer-entered email/mobile in Add, CSV import and Edit; preserve real-contact duplicate protection, fees, issuing and public registration. Empty contacts never identify another participant or paper; email-free rows show Print only. No records created or edited.
- [ ] Verify optional-contact intake and editing (blocked: owner confirmed changes only; no automated tests, browser checks or test data run; focused rule tests saved for later permission).
- [x] Certificate-only simplicity — phase 2: New event first asks "Certificates only" or "Full event"; a batch is made from a name and a date, opens People, and can never be published or opened for sign-up. Existing events unchanged.
- [ ] Verify the two-choice New screen and batch creation (blocked: owner asks for permission before any automated or browser check; none run, rule tests saved).
- [ ] Later phases: compact certificate hub (phase 3), batches without an Event Pass / credit-only billing (phase 4), explicit conversion to full event (phase 5). Until phase 4 a batch still uses the pilot event or an Event Pass.

- [x] Team-only "Preview page" for an event before publishing (same page as visitors get, registration and paper buttons inactive until published); public page stays hidden for drafts.
- [ ] Verify the draft preview on screen (blocked: owner asks for permission before any automated or browser check; none run).

- [x] Separate issued-certificate QR verification and verified-holder downloads from event publication; private unissued registrations remain hidden, and public event/registration gates stay unchanged.
- [ ] Verify private issued-certificate QR and owner-download flows (blocked: owner requested code changes only; automated tests and browser checks not run, no test users/data created). Automatic compilation passed; regression cases saved for later permission.

- [x] Souvenir Cover, Messages, Organising team and Extra pages use separate shared Fold sections matching Settings; existing summaries and locked fields retained. No automated tests, browser checks or test data run.

- [x] Synchronize certificate Save/Lock/Unlock across tab returns without active draft refetch. Paper settings and event switches (special certificates, fees, registration, publication and completion) save independently of certificate templates; reviewed their shared save paths.
- [ ] Verify certificate lock/unlock, saved design and settings-switch return flows on screen (blocked: awaiting permission for automated checks and a temporary test event).

- [x] Simplify People cards to name, Registration ID, contacts and compact status chips; full paper title, institution, source and certificate details stay under View details. Restore persistent pass actions, direct WhatsApp/email contact and eligible certificate sharing inside the three-dot menu. With permission: 26 tests passed; signed-in live checks covered checked-in passes, certificate email/WhatsApp, pending payment, paper detail, Edit and cancelled Check in; menus fit 320/411/768/1280px with no runtime errors. No messages sent or records changed. Attendance undo is not added; certificate email remains completion-gated.

- [x] Remove duplicate account statistics; align hosted, upcoming and issued-certificate navigation counts and simplify section framing. Verified signed-in section links and 320/411/768/1280px layouts, including zero hosted events; all 173 tests pass. Certificate eligibility, fees and account records unchanged.

- [x] Compact account profile, avatar photo actions and single-line section shortcuts; signed-in 320/411/768/1280px layouts, photo menu/file chooser and section links verified without changing account data. All 170 existing tests pass.

- [x] Restore new-event settings Back to all four choices, retaining the unsaved draft; signed-in manual/copy returns, retained form/AI/link inputs, unchanged saved settings and 320/411/768/1280px widths verified. 16 planning/intake tests passed; no event saved or paid AI/import run.

- [x] Remove duplicate Account navigation in event creation/hub and redundant settings import controls; retain header navigation and entry-step Back. Signed-in manual/copy/settings navigation and 320/411/768/1280px saved settings checked; 16 planning/intake tests passed. No event saved or paid AI/import repeated.

- [x] New-event sliding choice/input cards, backward draft preservation and direct saved-event settings with Account navigation; signed-in manual/copy flow, retained AI/link inputs, 320/411/768/1280px widths and reduced motion checked. Existing 16 planner/intake tests pass; paid AI reads and saving were not repeated.

- [x] Status-aware roster email/WhatsApp actions, compact email indicator, and resend menu; verified live downloaded/notified/unpaid participants, resend confirmation, and desktop/mobile roster.

- [x] Complete-frame certificate display and cached designer updates; verified signed-in event previews, sample PDF download, and mobile layout.

- [x] Enable Lovable Cloud
- [x] Create secure event, participant, OTP, wallet, role, and audit schema
- [x] Build shared design system and responsive shell
- [x] Build public home, event, embed, download, verification, and auth pages
- [ ] Build protected dashboard, scanner, certificate editor, wallet, and admin settings
  - [x] Protect the staff workspace with assigned roles and same-code email/mobile OTP
  - [x] Add secure Platform SuperAdmin staff role assignment
  - [ ] Re-enable required SMS codes (blocked: Brevo account has no SMS credits)
  - [x] Replace demo dashboard, roster, and settings data with live organization data
- [ ] Add server workflows for public data, registration, certificate verification, OTP, and check-in sync
  - [x] Add public event, registration, and certificate verification workflows
  - [x] Add participant registration OTP with matching email/mobile delivery
  - [x] Add camera scanning, offline guest list, and authoritative check-in sync
  - [x] Certificate download by Registration ID or email (list), certificate-ready emails on event completion
- [x] Add client-side bilingual certificate rendering and offline roster cache
- [x] Add PWA manifest/service worker and TWA readiness
- [x] Wallet with Razorpay demo mode
- [x] SuperAdmin tier limits, client deals, manual credits, credit use per certificate
- [x] AI writing assistant (descriptions, rules, WhatsApp invite, citations) and signature cleaner
- [x] Self-service mobile update (/update-contact) and CSV attendee import with checks
- [ ] Real Razorpay payments (blocked: waiting for live keys)
- [ ] Verify database security, builds, desktop/mobile layouts, and core flows
- [ ] AI teaser video generation (credits) — deferred by user
- [x] Certificate roles, event "special certificates" toggles, participant paper title, print selected PDF
- [x] Entry pass: compact size, readable QR, Save PNG, participant self photo upload (pass page + after registration)
- [x] Event hub: separate Overview (dashboard/graphs) and Accounts tabs, with links to Participants, Gate, Certificates, Settings
- [ ] Event hub: more insights on Overview later (BI)
- [x] Abstracts & Souvenir
  - [x] Abstract submission page (type or Word/PDF auto-fill), status check, organizer Papers tab with green/yellow/red badges, accept/reject emails, add-to-participants as presenter
  - [x] Souvenir front pages (messages, committee, AI polish) and Final Lock & Compile with one-time credit charge
  - [x] Print-ready A4 souvenir PDF + online e-souvenir on event page

- [x] Free plan: "Powered by Utsara · A Mangal Hands Initiative" on certificates & passes (hidden on paid plans)
- [ ] Pro: copy embed code for college website
- [x] Pro: team invitations (email + WhatsApp link) for coordinators and volunteers

- [x] Razorpay live keys save karna
- [x] GST tax invoices for plan & wallet payments (Wallet history link, A4 print/PDF, email receipt, buyer GSTIN until month end)
- [x] SuperAdmin "Revenue" page: net earnings, month-by-month (plans, credits, commission, GST, charges), payments list with invoices
- [x] Papers: organizer Add (type or fill from file), Import from Google Form sheet, Invite menu (copy notice / email registered people without a paper); People toolbar tidied into Add · Import · Actions. Not exercised live: saving a paper and sending invite emails.
- [x] Souvenir preview fits mobile widths with Fit/100% controls and isolated dialog scrolling; verified signed-in live preview at 320/390/768/1280px, close control, and a downloaded five-page A4 PDF.
- [x] Event auto-fill from brochure or web link: also fills fees, committee, partners, paper themes/last date, description, awards; shows what was found and what needs a manual look. Checked against the Adamas and Patna pages outside the screen; a full on-screen read was not run to avoid spending wallet credits.
- [x] Paper submission settings on the new-event form (filled from brochure/link, saved with the event) and on the Events screen; public event page shows the fee list and a Papers tab with "Submit paper". Checked on phone width; a new event was not actually saved.
- [x] Speaker photos and logos: photo per speaker in the event form (shown on the public page); a web link read also brings matched speaker photos, partner logos and the institute logo ("Use logo"). Checked with a temporary test organization on phone width (Adamas link: 10 of 10 photos, saved and shown publicly). Not from PDFs/posters: photos there are added by hand.
- [x] New-event radio choices: brochure/link, AI plan, copy past event, manual; creation opens a new draft without the old event switcher.
- [x] Split new-event creation into choice/input cards and collapsed settings; signed-in manual/copy transitions, retained drafts, AI/import inputs, and 320/411/768/1280px layouts verified. Paid AI/import calls and event saving not repeated; existing server behavior is unchanged.
- [x] AI planner fills editable fields directly; existing input and field-level AI tools remain, saving is explicit. Verified a real AI draft, Hindi/English descriptions, edited rules, paper settings and save/read-back in a temporary test organization.
- [x] Copy past event structure and paper settings without copying attendee/payment records; dates, early-bird offers and publication state reset. Verified at 411/768/1280px with no horizontal overflow; temporary test data removed. 38 focused tests passed.
- [x] One sheet for People and Papers: paper columns in the People sheet list presenters under Papers (title, theme, file link, "abstract awaited"); card actions Attach file / Open file / Ask author; Word files read free at the organizer desk; only the very same paper is refused, with its number; Registered / Not registered tag by email. Checked on a temporary event at phone width (import, attach, save, add). Not exercised: the "Ask author" email and an author completing an awaited paper through the public link.
- [x] Paper cards: one colour per state (green only when fully ready), all actions inside the three-dot menu, Delete paper with confirmation. Checked at phone width on Dastak (colours, menu, confirmation, Keep); an actual delete was not performed on real papers.
- [x] Souvenir: four collapsible parts (Cover, Messages, Organising team, Extra pages); cover Simple / AI design (credits from Platform settings) / Own picture with live mini cover; messages suggested from the event, AI draft, Print to sign, signed letter as picture or PDF; extra full pages and back cover. Checked at phone width on Dastak (sections, print-to-sign PDF, designed back cover in preview; trial entries removed). Not exercised: a real AI cover picture and AI draft (would spend credits / call AI), PDF upload, own-picture covers.

- [x] People single-menu actions verified with permission: 23 roster action/fee tests passed; signed-in 320/411/768/1280px checks show no horizontal overflow, all individual actions inside one menu, Edit opens/closes, and Check in confirmation cancels. No records saved, messages sent, or attendance changed.
- [x] Print dialog: "Print background" and "Print signatures" switches for pre-printed paper / pen signatures; downloads stay complete. Not yet checked on screen or by tests (awaiting permission).
- [x] Certificate design on one page: six collapsible parts (Basics, Text, Logos, Signatures, Background with "Design with AI", Special), certificate below with tap-to-edit bar, Sample PDF, Save and Lock. Not yet checked on screen (awaiting permission).
- [x] Certificate design clean-up: settings-style cards (details + language merged, logos, signatures, background, special), "Move items" switch against accidental touches, signatures only from saved list with add-here, name bold with wrapped designation, AI credits only, AI citation gets full event context. Not yet checked on screen or by tests (awaiting permission).
- [x] Download button already says "Download PDF"; no "300 DPI" wording left on any button

- [x] Separate organizer AI errors from private platform service alerts; preserve allocated wallets and reject failed/incomplete AI responses before charging. Platform Wallet/Settings show observed status and private funding/access alerts; design failures appear next to the AI button. Automatic build passed; tests/browser checks not run because permission was skipped.
- [ ] Display live master AI balance (blocked: no supported app-readable balance endpoint available; organizer allocations must not be substituted for it).
- [x] Languages limited to two (main + optional second) on Platform settings, organization choice and event description; default English + Hindi; older saved text untouched. Not checked on screen or by tests (awaiting permission).
- [x] Certificate designer: copy-from-another-event removed; signature size (60–150%); smaller/bigger buttons on every size; five ink colour dots; clearer selection box. Not checked on screen or by tests (awaiting permission).
- [x] Plan validity: Institution Pro and custom (Enterprise) plans carry from–till dates (1 year), end automatically (back to Free / Pay per event), renew adds a year; dates shown on Overview, My workspaces and Platform → Organizations (with "Valid till" for custom dates). Existing 2 Pro orgs counted from the day they got the plan (owner may still choose "from today"). Not checked on screen or by tests (awaiting permission). Renewal reminder email not built.
- [x] My account page: coloured sections and jump tabs, one main button per row with the rest in a three-dot menu, status fixed before Open hub, names kept to two lines. Not checked on screen (no permission asked for a browser check).
- [x] Certificates-only step 3: batch hub reduced to People · Certificates · Settings (opens on People), settings form trimmed to name, date, logos, signatures, special certificates, status. Not checked on screen or by tests (owner asked for changes only).
- [x] Certificates-only step 4: a batch needs no Event Pass and is not counted as an event; "+ New" is always open and Full event shows the pass notice; pay-per-event batches use the Free monthly certificates, then credits (owner confirmed). Not checked on screen or by tests (owner asked for changes only).
- [x] Certificates-only step 5: "Turn into full event" in a batch's Settings > Status, with confirmation; uses the pilot or one Event Pass, opens plans when neither is left, stays a draft, one way only. Not checked on screen or by tests (owner asked for changes only).
- [x] Speed, second round, part 1: database look-up indexes on nine links, signed-in user checked once per query in 20 access rules (same access as before), instant taps on phones. Not checked on screen or measured (owner asked for changes only).
- [x] Speed, second round, part 2 (owner approved): event report collector emails in one service-only, event-scoped read alongside quota; standalone souvenir and scanner loaded through lazyPanel; lossless 512px install icon reduced from 127,293 to 69,308 bytes (artwork unchanged), touch PNG and old URLs retained. No automated tests, browser checks or test data run; speed and live installation not measured.

- [x] Standard Event Pass and Conference Pro Pass: two per-event passes (1 pass = 1 full event), papers and souvenir only in Conference Pro, upgrade of a Standard event by paying the difference, Institution Pro (yearly) includes Conference Pro. Pilot event is Standard; events made earlier keep papers. Prices in Platform settings (Conference Pro starts at ₹9,999).
- [ ] Later, if wanted: pass choice in "Turn into full event" when both kinds are held; grant passes from the platform admin screen.

- [x] Separate Standard / Conference Pro certificate allowances across Super Admin, issuing, event reports, wallet and pricing; preserve monthly Certificate Lite and yearly-plan rules.
- [ ] Verify focused allowance rules and Pricing screen (deferred: owner chose code changes only; no automated tests, browser checks or test records).

- [x] Set Conference Pro’s initial total to the owner-approved 1,000 certificates per event; Standard remains unchanged at 500.

- [x] Online / Hybrid events, phase 1: private meeting link and joining note in event settings, Join online in My account (registered, fee clear, 30 minutes before start until the end), automatic online attendance, Present online / Remove online for organizers, online count in the hub and report. Not checked on screen or by tests (owner chose no checking).
- [x] Online / Hybrid: separate Online settings directly below Basic information, private optional recording link, Watch recording after the event for all fee-cleared registrations, without marking attendance.
- [ ] Verify Online settings and recording access (blocked: awaiting owner's permission for tests/browser checks; focused rule tests saved, no test users or records created).
- [ ] Online / Hybrid later: Join button in confirmation and reminder emails (not requested in this change).

- [x] Feedback #39b: Partner-logo Upload plus direct image links in Event settings and certificate designer; validated private copies, existing logos preserved. Compilation passed; automated/browser checks not run at owner request.
