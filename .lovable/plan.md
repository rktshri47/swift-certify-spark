# Fix: Shashwat Aksh Tiwari's print checkbox is disabled

## What was found
- In this event his record says **fee pending** (presenter role).
- But the event is now **free** (no registration fee).
- The roster blocks printing for anyone whose fee is "pending", even when the event no longer charges a fee. Most likely the event was paid when he registered and was changed to free later, and his old "pending" status stayed behind.

## Fix
1. **Free events never lock certificates for fees.** On the roster, the "Fee pending · certificate locked" label and the disabled checkbox will appear only when the event actually charges a fee. Same rule for single download, batch print and the participant's own dashboard, so all places agree.
2. **Clean up old records.** When an event is switched from paid to free and saved, everyone still marked "fee pending" in that event becomes "no fee needed".
3. **Fix existing data now.** Update the current "pending" records in free events (including Shashwat's) to "no fee needed".
4. Add a small test: free event + pending status → certificate can be printed; paid event + pending → locked.

## Technical details
- Add helper `isFeeLocked(paymentStatus, eventIsPaid)` in a shared lib; use in `RosterPanel.tsx`, `PrintSelected`, certificate issue server checks and dashboard.
- Roster data must include the event's `is_paid`.
- In the event save server function: if `is_paid` becomes false, `update participants set payment_status='not_required' where event_id=? and payment_status='pending'`.
- One-time data migration doing the same for all free events.
