import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Utsara" },
      { name: "description", content: "Terms for using Utsara accounts, events, certificates, event passes and paid services." },
      { property: "og:title", content: "Terms of Service — Utsara" },
      { property: "og:description", content: "Responsibilities and terms for organizers and participants using Utsara." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://utsara.com/terms" }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return <LegalPage title="Terms of Service" intro="These terms govern use of Utsara, operated by MANGAL HANDS (OPC) PRIVATE LIMITED. Please read them along with our Privacy Policy before using the service.">
    <section><h2>1. Your account</h2><p>Provide accurate information, keep your account secure and use only accounts and organizations you are authorized to access. Organizers must have authority to act for their institution and invite team members. Tell us if you suspect unauthorized access.</p></section>
    <section><h2>2. Organizer and participant responsibilities</h2><p>Organizers are responsible for their event descriptions, registration requirements, fee categories, attendance decisions, submitted content, signatories and certificate eligibility. Participants must provide accurate details and follow the organizer’s event rules.</p><p>Upload names, logos, signatures, photographs and papers only when you have the right and any necessary permission to use them. Do not submit unlawful, misleading, infringing or abusive content, impersonate others, create false certificates or attempt to bypass access or payment controls.</p></section>
    <section><h2>3. Certificates, papers and AI assistance</h2><p>Utsara provides tools for preparing and verifying certificates. The issuing organizer remains responsible for the accuracy of the credential and the underlying achievement. A verification result confirms the stored credential record; it is not independent accreditation or an endorsement by Utsara.</p><p>Organizers and authors remain responsible for the accuracy, authorship and publication rights of papers and souvenir content. Review AI-assisted text and designs before saving, issuing or publishing them. Generated output can contain errors.</p></section>
    <section><h2>4. Plans, passes and payment</h2><p>Available prices, included certificate allowances and features are shown on the pricing and purchase screens. Each Standard Event Pass or Conference Pro Pass covers one event, not a recurring monthly subscription. Institution Pro has yearly validity. Custom arrangements follow the agreed offer and validity.</p><p>Certificate Lite has no event-pass charge; its included certificate allowance and any additional credit charges follow the displayed settings. Additional usage, wallet credits and upgrades follow the amounts shown before purchase. A Standard event’s Conference Pro upgrade is charged at the displayed price difference.</p><p>Payments are processed through the available payment service. Keep your payment reference and invoice. These terms do not change the purchase options or charges shown in the app.</p></section>
    <section><h2>5. Event fees, cancellations and payment issues</h2><p>Participant event fees are separate from Utsara plan or wallet purchases. The event organizer is responsible for the event, its cancellation terms and participant refund decisions. Contact the organizer first about an event fee or an event that did not take place.</p><p>An organizer may choose that participants pay an online convenience fee on top of the event fee. It applies only to online payments and is shown separately, with the total, before you pay.</p><p>For a failed, duplicate or disputed Utsara plan or wallet payment, contact help@mangalhands.com with the transaction reference. Requests are reviewed against payment records, the purchase terms and applicable law. This page does not create an automatic refund entitlement or take away any statutory rights.</p></section>
    <section><h2>6. Privacy and service providers</h2><p>Our <Link to="/privacy">Privacy Policy</Link> explains how account, event and payment information is used. External payment, sign-in, video and meeting services have their own terms. Organizers must handle participant information responsibly and avoid publishing private information without appropriate authority.</p></section>
    <section><h2>7. Availability and misuse</h2><p>We aim to keep the service available, but maintenance, technical failures and third-party interruptions can occur. Keep copies of important event materials and downloads. We may restrict access when necessary to address misuse, security risks or legal requirements.</p></section>
    <section><h2>8. Legal rights and updates</h2><p>These terms are subject to applicable Indian law. Nothing in them excludes rights or remedies that cannot lawfully be excluded. We may update these terms; the current version and effective date will be shown here. Any separate written agreement applies to the services it covers.</p></section>
  </LegalPage>;
}