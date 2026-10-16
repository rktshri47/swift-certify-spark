# Event-wise certificate language model (global, not only English + Hindi)

## Expert direction
- Language is chosen **per event**, not fixed for the app. Organization languages become only a default.
- Each event chooses: **one language** (only English, or only Tamil, etc.) or **two languages** (English + any one). Three languages only for special cases.
- The CSV asks only for the **name as people normally write it** (usually English/Latin). The second-language name is **created automatically**, never typed in Excel.
- Every auto-made name is shown for review; the organizer can fix it in the roster, and the participant can fix it within the existing 24-hour correction window. After the window closes or the certificate is opened, the name is locked (same rule as today, so everything converges).

## What the organizer will see
1. **Event form → "Certificate language"**: Single language / Two languages, with language pickers (all 19 current languages, RTL like Arabic/Urdu supported).
2. **CSV upload**: columns Name, Mobile, Email (+ optional ones). An optional "Name in <second language>" column is accepted if they already have it. Preview shows the auto-made second name with an edit box per row and a "Needs review" mark.
3. **Roster**: each row shows Name, second-language name (if event is bilingual), mobile, email, organization, source badge (Web / Upload / Staff), and an **Edit** button. A filter "Names to review".
4. **Certificate design**: preview uses the event's languages; in single-language mode the second name line is hidden automatically.
5. **Participant self-correction**: in the 24-hour window they can fix name in both languages.

## Converting names (transliteration)
- Uses AI once per upload (batch), not per certificate; result stored, so certificates stay exact and repeatable.
- Free for organizers (small cost, it is core to the product) — or counted against AI credits; decide below.
- Names already in the target script are left as-is.

## Technical details
- `events`: add `certificate_languages text[]` (1–3 codes, default from organization) .
- `participants`: add `registration_source` (web | upload | staff), `name_local_lang` (code), `name_local_status` (auto | reviewed | participant_fixed).
- Server function `transliterateNames({eventId, names[]})` via Lovable AI (gemini flash), returns per-name result; cached by (name, lang).
- `importParticipants` / `AddAttendee` / public registration set `registration_source`; new `updateParticipant` server function for organizer edits (blocked once name is locked), shared lock logic with typo-window.
- `getStaffRoster` returns mobile, email, org, designation, source, local name status.
- CertificateRenderer reads event languages; hides secondary-name line when single language; sets `dir="rtl"` and correct Noto font per script.
- Tests: single-language event never shows second name; locked name rejects organizer edit; import sets source = upload.

## Order
1. Event language setting + renderer respects it.
2. Roster details, source badge, Edit.
3. Auto-transliteration on upload/add with review.
4. Participant correction window covers both names.
