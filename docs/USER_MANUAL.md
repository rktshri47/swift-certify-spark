# Utsara User Manual
## Version 6.0 — A Mangal Hands Initiative

# 1. Introduction
Utsara is a mobile-first platform for running events end to end: registration, fee collection, attendance, beautiful bilingual certificates, and instant public verification. It works in any modern browser and can be installed on a phone like an app.

## Key benefits
- Certificates that cannot be faked: every certificate has a unique ID (for example CGM-2026-1G57226J1) issued and sealed by the server.
- Anyone can verify a certificate by scanning its QR code — no login needed.
- English and Hindi (Devanagari) on the same certificate.
- Attendance can be recorded even with a weak internet connection.
- Online fee collection with automatic confirmation.

## What you need
- A smartphone, tablet or computer with Chrome, Edge, Safari or Firefox.
- An internet connection (check-in desks can continue briefly offline).
- A verified email and mobile number for the organization.

# 2. User Roles
| Role | What they can do |
|---|---|
| Platform SuperAdmin | Sets plan prices, certificate limits, credits per certificate, gateway fee and platform-wide settings. |
| Organization Admin | Manages the organization profile, logo, team, wallet, bank accounts and payouts, and all events. |
| Event Manager | Creates and runs events, manages participants, designs certificates, uses the wallet. |
| Event Coordinator | Helps run assigned events: participants, attendance and communication. |
| Volunteer / Desk Staff | Scans QR passes and records attendance at the venue. |
| Participant | Registers, pays fees, receives a pass, and downloads the certificate. |

Team members join only through a one-time invitation link sent by an Organization Admin. The number of team members depends on your plan.

# 3. Organization, Plans and Wallet
## 3.1 Creating your organization
1. Open the website and choose Sign up as organizer.
2. Enter the organization name, your name, email and mobile.
3. Your organization starts on the Free Community plan and you become its Organization Admin.
4. Upload your logo once in Organization settings — it appears on every event's certificate design.

If you belong to more than one organization, switch between them from My Account.

## 3.2 Plans
- Free Community: one lifetime pilot event per organization, one branch.
- Pay-per-Event: buy an event pass for each new event.
- Institutional Pro: unlimited events, up to three branches.
- Enterprise: unlimited events and branches, custom needs.

Current prices and certificate limits are always shown in the app; they are set by the platform and may change. Use the Plan Finder to pick the right plan.

## 3.3 Wallet and credits
Each certificate uses a fixed number of credits (set by the platform). Free credits included with your plan are used first, then your organization wallet. Add credit from the Event Hub Overview or the Organization Wallet page. Organization Admins and Event Managers can see the wallet.

# 4. Events and the Event Hub
## 4.1 Creating an event
1. Go to My Events and press New event.
2. Fill in title, dates (single day or a date range), venue, and mode: Offline, Online or Hybrid.
3. Add co-hosts or sponsors with their logos if needed.
4. Set the fee (or keep it free) and turn Registration open on.
5. Save. Share the public event page link.

Registration is controlled only by the Registration open switch, not by the event dates.

**Auto-fill from a brochure or web link.** On a new event, drop the brochure (PDF or picture) or paste the event web page link and press **Read link**. The app fills in the title, dates, venue, description, rules, speakers, schedule, fee categories, committee, partners and paper themes with the last date. It fills only empty boxes, shows what it found, and lists anything it could not place (for example bank details or fees in foreign currency). Check everything, then save. Each read uses 5 credits. From a web link it also brings the speakers' photos and logos it can match with confidence; a logo found for your institution is offered with a **Use logo** button. Photos are not taken from PDFs or posters.

**Speaker photos.** In the Speakers section, tap the circle beside a name to add or change the photo. It appears on the public event page.

## 4.2 The Event Hub
Every event has one hub with these sections:
- Overview — key numbers, quota and credit status.
- Participants (People) — the single list of everyone in the event.
- Finance — money in, money out and the balance, with bills and a report; participant fees are below it. Tap any fee card to open the matching participant list.
- Papers — abstracts and souvenir book.
- Certificate Studio — design the certificate.
- Volunteer Desk — scanning and attendance.

## 4.3 Event status
- Draft: being prepared, not public.
- Published: visible, registration can be open.
- Completed: event is over; eligible participants can now get certificates. Marking an event completed hides public registration.

# 5. Participants
## 5.1 Adding participants
- Public registration: participants fill a short form and set a password. Fee category and papers are handled later on their dashboard.
- Bulk import: upload a CSV or Excel file with name (English and Hindi), mobile and email. Duplicates (same mobile or email) are skipped and existing payment records are never touched.
- Manual add: add one person from the Participants tab.

## 5.2 Certificate eligibility — all five must be true
1. Attendance recorded (checked in).
2. Fee paid or exempted.
3. Certificate enabled for that person.
4. Event marked Completed.
5. Enough certificate quota or credits.

## 5.3 Roles on certificates
Each participant can have a role (Participant, Speaker, Volunteer, Organizer, etc.) with an optional detail. The role sentence on the certificate is generated automatically and looks the same in preview, download and printing.

## 5.4 Filters and badges
Use the chips Paid, Pending and Exempt to filter the list. Badges show progress: green fee badge (paid), award badge (certificate opened), file badge (certificate downloaded).

## 5.5 Smart actions
Buttons next to each person change with their status:

| Status | What you see |
|---|---|
| Not checked in | Check-in and send pass |
| Checked in, fee pending | Send pay link |
| Eligible, not yet emailed | Email certificate link |
| Emailed, not downloaded | WhatsApp link and "Email sent" indicator |
| Downloaded | Only badges; resend options in the three-dots menu |

For many people at once, use Email certificates — it only reaches eligible people who have not been emailed yet.

## 5.6 Attendance for online and hybrid events
**Joining link.** In Settings → Basic information, choose Online or Hybrid as the format. The separate **Online settings** section opens immediately below it; paste the meeting link there (Zoom, Google Meet, Teams or YouTube Live). A short joining note, such as a passcode, is optional. The link never shows on the public page. In-person events have no Online settings section.

**Joining.** A registered person whose fee is clear sees **Join online** in My account. It opens 30 minutes before the start and closes when the event ends. Pressing it opens the meeting and marks the person present online.

**Recording.** Add an optional **Recording link** in Online settings and save the event. After the event ends or is marked completed, **Watch recording** appears in My account for all registered people whose fee is clear, including those who missed the live session. Watching never marks attendance. The link is not shown on the public event page. Utsara controls release of the link; the recording host's sharing settings control who can open a forwarded link, so set those permissions appropriately.

**Correcting attendance.** In People, open the three-dot menu of a person: **Present online** marks someone who joined another way, and **Remove online** takes it back until their certificate is issued. In a hybrid event, people at the venue are still checked in by scanning their pass.

Use Actions → Mark all attended for a whole group. Every action is recorded in the activity log.

# 6. Fees and Finance
## 6.1 Fee settings
Set the fee for the event and any exempt categories. If you change the fee later, all unpaid participants are updated automatically; paid and exempt people are never changed.

## 6.2 Online payments
Participants pay through a secure payment page — no login needed. Each person has a personal pay link that you can send by email or WhatsApp. Payments confirm themselves automatically, even if the participant closes the browser after paying through UPI.

## 6.3 Offline payments
For cash or bank transfer, open the person and choose Mark paid (Offline).

## 6.4 Fee reminders
Reminder emails go only to people with pending fees and a valid email, and include their pay link.

## 6.5 Bank accounts and payouts (paid events only)
1. Organization Admin adds one or more bank accounts; one is marked primary.
2. The account must be verified before any money can be requested.
3. Each paid event chooses its payout account.
4. The Finance section shows total collected, the payment gateway fee (shown in the app), and net amount due.
5. Payouts can be partial; each payout is recorded in the ledger.

## 6.6 Income, expenses and the finance report
1. Open the event, then **Finance**. Participant fees and online payment charges are already counted.
2. **Add expense** for each bill: what it was for, amount, category and date. You can add who was paid, who handled it, and a photo or PDF of the bill.
3. **Add income** for sponsors, a college grant, stalls or donations. Do not add participant fees again.
4. **Report for accounts office (PDF)** opens a printable A4 statement. **Expense sheet** downloads only the expenses with their total, and **Full accounts** downloads everything; both open in Excel.

Utsara credits used on the event are listed separately and are not taken from the balance, because they were paid for when the wallet was recharged. If the event paid for a recharge or an Event Pass, add it as an expense. AI used before an event is first saved cannot be linked to it. Only organization admins and event managers can see or change income, expenses and bills; volunteers cannot.

# 7. Certificate Studio
- Choose a background or template, portrait or landscape A4.
- Place text fields such as name, Hindi name, role, event title, dates, certificate ID and QR code.
- Add your organization logo and sponsor logos.
- Preview with real participant data. The full certificate appears at once, sharp and print-quality.
- Certificates on the free plan include a small "Powered by Utsara · A Mangal Hands Initiative" footer.

# 8. Issuing and Downloading Certificates
## 8.1 How participants get their certificate
1. Open the email link, or visit the Download page directly.
2. Enter email or Registration ID.
3. Enter the 4-digit code received.
4. Press Open certificate, then Download.

Both paths work exactly the same and update the badges.

## 8.2 Verification
Anyone can scan the QR code on a certificate or open the verify page and enter the certificate ID. The page confirms the name, event and organization.

## 8.3 Name corrections after issue
Open Participants, find the person, press Edit and correct the spelling. The certificate ID and QR remain the same; the certificate is re-sealed and the participant sees the corrected name on the same link. Mobile and email cannot be changed after a certificate is issued (the same Indian number with or without +91 is treated as unchanged). Your organization name on old certificates stays as it was when issued.

# 9. Call for Papers and Souvenir
## 9.1 Abstracts
Turn on Call for papers in the Papers section. Participants submit abstracts from their dashboard; staff review and mark them approved or rejected.

## 9.1a Papers with more than one author
- A joint paper is sent only once, by one author, with the co-authors listed on it. Each author who attends registers separately.
- When you attach an author's Word file to a paper, every author named in the file is read. Check the Main author and Co-authors boxes, add or remove names, then Save.
- If the file does not name the person the paper is listed under, a warning is shown so a wrong file is not saved under their name.
- The presenter's certificate names the co-authors. A co-author who is registered (same email) gets a co-author certificate; co-authors who did not register appear in the souvenir only.
- For a prize such as Best Paper, open the person in Participants, choose the role "Winner / prize" and type the award.

## 9.1b Paper colours and the three-dot menu

Each paper shows one colour: **green** ready for the souvenir (accepted, included, complete, fee settled), **blue** under review, **amber** abstract awaited, **orange** needs attention, **grey** left out of the souvenir, **red** not selected. Tap a colour chip above the list to see only those papers.

All actions are inside the three-dot menu on the card: accept (oral or poster), ask correction, not selected, edit, leave out of or include in the souvenir, add to participants, and **Delete paper**. Delete asks for confirmation; the person stays in People, and a book already published changes only when you compile it again.

## 9.2 Old Hindi fonts
Files typed in older Hindi fonts are converted to standard Hindi text automatically, free of cost. Smart AI reading is used only when needed and when the event allows it.

## 9.3 Souvenir book
The book is set up in four parts that open one at a time; each heading shows what is already done.

1. **Cover** — the institution, logo, event name, dates and venue come from the event. Choose *Simple*, *AI design* (pick a style, optionally add a wish; AI paints the picture and your title, logo and dates are printed over it exactly as typed; each picture uses credits shown on the screen) or *Own picture* (a picture or PDF of your finished cover).
2. **Messages** — *Add message* suggests people already named in the event (patrons, convener, speakers). Type the message, or a few points and tap *AI draft*; *AI Polish* tidies a full text. *Print to sign* downloads the page with room for a signature; when the signed copy comes back, attach it with *Signed letter* (picture or PDF). The book then prints the signed letter instead of the typed text. A letter received ready-made can be attached straight away.
3. **Organising team** — filled from event settings; edit freely here without changing the event.
4. **Extra pages** — full-page advertisements, notices or photos (picture or PDF), placed before the contents or at the end, and a **back cover**: none, designed (logo, your contact lines and the partners from event settings) or your own picture.

Use **Preview book** any time (free). **Final Lock & Compile** publishes the book online; charges apply once per abstract.

# 10. Volunteer Desk
1. Volunteers sign in and open the Scan page.
2. Allow camera access and scan the participant's QR pass.
3. Attendance is recorded instantly.
4. If the internet drops, scans are kept on the device and synced later. The server always has the final say.

# 11. Troubleshooting and FAQ
**A participant did not get the email.** Check spam, then use Resend from the three-dots menu or send the WhatsApp link.

**Payment done but shows pending.** Ask the participant to reopen their pay link — it re-checks automatically. If paid in cash, use Mark paid (Offline).

**Certificate shows "ready" but registration is needed.** The event may be marked Completed; reopen registration or import the participants.

**Name spelling wrong.** Use Edit as described in section 8.3.

**Duplicate entries after import.** Duplicates are skipped automatically; check the import summary.

**Not enough credits.** Add credit from Event Hub Overview or Organization Wallet.

**Who did what?** Important actions (bulk attendance, fee changes, edits) are kept in the activity log.

# 12. Support
For help contact your platform administrator. Utsara — A Mangal Hands Initiative. Website: utsara.com
