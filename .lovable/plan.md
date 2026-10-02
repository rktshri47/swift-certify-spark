# Next step: SuperAdmin controls and credit usage

## What you will get
1. **Tier limits (Settings page)** — sliders for the free certificate limit of each plan (Free Community, Institutional Pro, Enterprise), the credit-to-rupee rate, and the price of each recharge pack (amount, credits, label like "Popular").
2. **Client deals (new "Organizations" page, SuperAdmin only)** — list of all organizations with tier, wallet balance and certificates used this month. For each one you can:
   - change its plan
   - set a special certificate limit and a special credit rate (overrides the defaults)
   - add or remove credits by hand with a reason (e.g. goodwill, correction)
3. **Credits used per certificate** — when a certificate is opened for the first time:
   - within the organization's monthly free limit: free
   - beyond the limit: 1 credit is taken from the wallet
   - wallet empty: the attendee sees "Certificate temporarily unavailable, the organizer has been notified", and the organizer gets an email to recharge
   - every deduction shows in Wallet history
4. **Wallet page** shows "Free certificates left this month" next to the balance.

## Technical details
- Credit deduction is a single database function (locks the organization row, checks the quota, inserts a usage transaction, updates the balance) so two downloads at once can never overspend. It runs in the same server step that signs the certificate; if there aren't enough credits, the certificate isn't signed.
- Monthly usage is counted from certificates issued this calendar month (IST).
- New server functions: getOrganizationsAdmin, updateOrganizationPlan, adjustWalletCredits, updateRechargePacks — all limited to platform_admin, all audited.
- Settings page gets the extra tier sliders and the pack editor; quota defaults are read from the platform settings already stored.
- Organizers can't change their own plan or limits — only the SuperAdmin can.
