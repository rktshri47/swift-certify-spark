# CerGeMA v6.0 implementation plan

## Goal
Build CerGeMA as a mobile-first event operations platform covering public event registration, dual-channel verification, offline gate check-in, certificate generation and verification, organization administration, and platform administration.

## Product structure
- **Public home (`/`)**: active and completed events, certificate lookup, language and theme controls.
- **Event page (`/events/$slug`)**: bilingual event information, speakers, schedule, downloads, venue/virtual details, sponsors, and registration or certificate-download state.
- **Embeddable event (`/embed/events/$slug`)**: compact borderless registration/event view suitable for an iframe.
- **Certificate portal (`/download`)**: lightweight certificate lookup, OTP verification, preview, and local PDF/PNG export.
- **Certificate verification (`/verify/$certificateId`)**: public authenticity result exposing only safe certificate fields.
- **Account access (`/auth`)**: organization staff and volunteers sign in securely.
- **Protected operations**: organization dashboard, event editor, attendee roster, certificate designer, wallet/usage, offline gate scanner, sync queue, and super-admin settings.
- **Mobile navigation**: thumb-accessible bottom bar for signed-in operational screens; desktop receives a compact sidebar/header.

## Data and security
- Create organization memberships and a separate role table for platform admin, organization admin, event manager, and volunteer permissions.
- Create events, certificate templates, participants, registrations/check-ins, audit logs, wallet transactions, OTP challenges, and platform settings with explicit grants, indexes, timestamps, and row-level access rules.
- Replace the supplied unrestricted participant read policy with purpose-specific public verification that reveals only non-sensitive certificate information.
- Restrict organization, roster, certificate-template, wallet, and audit access by membership and role.
- Store OTP digests rather than plaintext codes, enforce a 10-minute expiry, limit attempts, and record dispatch/check-in actions.
- Seed a polished demonstration organization and event in the migration so the first screen is useful immediately.

## Registration and dual-channel verification
- Implement registration validation and duplicate prevention around event and mobile number.
- Implement OTP dispatch as a TanStack server endpoint/function, using cryptographically secure codes and concurrent channel adapters.
- Keep SMS/WhatsApp and email providers configurable through server-side secrets; show an honest unavailable state until provider credentials are supplied.
- Implement OTP verification, expiration, retry limits, and safe generic responses that do not reveal whether personal details exist.

## Offline gate operations
- Add an IndexedDB roster cache keyed correctly by certificate token, plus event-scoped caches and pending check-in mutations.
- Provide camera/manual token scanning, instant local duplicate detection, offline status, roster refresh, queued sync, conflict handling, and a visible unsynced count.
- Sync changes through authenticated server functions and preserve an audit trail; never trust an offline device as the final authorization source.
- Add installable PWA metadata, icons, service worker caching, offline shell behavior, and TWA-ready manifest fields without caching sensitive APIs or OAuth callback paths.

## Certificates
- Build a typed canvas renderer with bilingual text, automatic RTL handling, QR verification URL, signatures, citation text, and a forensic SHA-256 digest.
- Render only in the browser and lazy-load QR/PDF libraries on the certificate screen to protect initial performance.
- Support PDF and PNG export, loading/error states, font readiness, image CORS failures, portrait/landscape templates, and stable high-resolution output.
- Add a visual certificate template editor with draggable field coordinates and preview data for authorized staff.

## Admin experiences
- Organization dashboard: event health, registrations, attendance, issued certificates, credit balance, and recent activity.
- Event CMS: bilingual content, speakers, schedule, downloads, registration state, event completion, and embed preview.
- Super admin: tier quota sliders, credit exchange rate, recharge packs, organization verification, and client-specific quota/rate overrides.
- Wallet/payment screens: region-aware Razorpay versus Stripe routing boundaries, transaction history, and clear provider-not-configured states until payment integrations are connected.

## Visual direction
- Use a crisp civic-tech/event-operations identity: warm white and ink surfaces, emerald trust/status color, saffron action accent, and restrained blue data accents.
- Use compact square-edged cards, strong information hierarchy, legible bilingual typography, dark mode, accessible contrast, and motion only for meaningful feedback.
- Generate a small cohesive visual asset set for the demo event and certificate background; avoid generic stock imagery.

## Technical implementation
- Keep the project’s TanStack Start router rather than introducing React Router; each requested URL gets a file-based route with unique metadata.
- Use Lovable Cloud through generated browser clients, authenticated server functions, and protected route layouts; external HTTP callbacks use secured `/api/public/*` handlers.
- Use TanStack Query for route data, Zod for all external/input validation, Dexie for offline storage, and lazy imports for QR/PDF/scanner code.
- Add narrowly scoped reusable UI primitives and semantic design tokens; no raw color values in page components.
- Record structural decisions in `AGENTS.md` and maintain a lean `roadmap.md` while implementing this multi-part scope.

## Verification
- Validate migrations and access policies, run database security checks, and test public versus staff/admin access.
- Exercise registration, OTP validation logic, event completion switching, offline scan/duplicate/sync behavior, certificate generation/download, and public verification end to end.
- Verify desktop and mobile layouts with screenshots, check dark mode and bilingual/RTL rendering, inspect bundle splitting for `/download`, and confirm PWA install/offline behavior.

## External blockers
- Live SMS/WhatsApp dispatch requires a supported provider account and credentials.
- Live transactional email requires an enabled email provider/domain.
- Razorpay and Stripe checkout require their respective merchant accounts and credentials.
- TWA store packaging/signing requires the final published domain, Android application ID, and signing certificate fingerprint.
