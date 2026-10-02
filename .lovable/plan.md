# Download certificates with Registration ID + email

## What changes for attendees
1. **At registration:** the screen and the confirmation email show a **Registration ID** (e.g. CGM-2026-X8K9P) and a QR code for the gate. The words "certificate ID" are no longer used anywhere at this point.
2. **During the event:** they show the Registration ID or QR code at the gate, the same as now.
3. **After the event:** when staff mark the event as completed, each checked-in attendee gets an email: "Your certificate is ready". It includes their Registration ID and a link to the download page.
4. **Download page:** asks for **Registration ID + registered email**, then a 4-digit email code, then shows the certificate. Before the event is marked completed, it says "Your certificate will be available after the event ends." It doesn't send a code.

## What changes for staff
- The Events editor gets a **"Mark event completed and notify attendees"** button, with a confirmation step. It closes registration, marks the event completed and sends the "certificate ready" email once to each checked-in attendee who has an email. Pressing it again won't send a second email.
- The roster shows a "Registration ID" column and whether the ready email went out. Staff can resend it to one attendee.
- Each notification run is saved in the activity log.

## Certificate generation
- A certificate's signature and hash are created only after the event is completed, when the attendee first downloads it. A certificate can never be issued during the event.
- The public verification link keeps the same ID, so the QR codes on certificates don't change.

## Technical details
- The existing `participants.certificate_id` column holds the Registration ID. Only the labels change, so already-registered attendees (e.g. Keerti) keep their IDs.
- Migration: add `certificate_ready_notified_at timestamptz` to participants.
- `startCertificateDownload` / `verifyCertificateDownload`: require `events.is_completed = true` plus check-in. Keep the generic answer when the ID and email don't match, and say clearly when the event isn't completed yet.
- New staff server function `completeEventAndNotify(eventId)` (org-scoped manager/admin): sets is_completed, is_registration_open=false. It loops over checked-in participants where notified_at is null and sends a per-recipient email through the existing Brevo email path (idempotent via notified_at), then audits. Plus `resendCertificateReady(participantId)`.
- Update copy in RegistrationForm, the registration confirmation email, the download page, the roster and the event page.
