# CerGeMA roadmap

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
- [ ] Wallet with Razorpay (demo mode first; real keys later)
- [ ] Verify database security, builds, desktop/mobile layouts, and core flows
