/** Common questions, shown in full on Pricing. */
export const FAQ = [
  { q: "Do I need an Event Pass just to issue certificates?", a: "No. Choose Certificate Lite, add names or upload a spreadsheet, and issue verified certificates. Create unlimited batches without an Event Pass. Your applicable monthly free allowance is used first, then wallet credits." },
  { q: "Do Certificate Lite batches get a separate free allowance?", a: "No. Batches share the applicable monthly allowance. If you buy event passes, Certificate Lite still uses the Free plan's monthly allowance, not the certificates that come with a pass." },
  { q: "Which pass should I choose for a full event?", a: "Choose a Standard Event Pass for a workshop, training, fest or sports event that needs a public page, online registration, fee collection and certificates. Choose a Conference Pro Pass when you also need paper submissions, review and a souvenir book. Souvenir compilation and optional AI helpers use credits." },
  { q: "Can I use one pass for many events?", a: "No. One pass is used by one full event. Buy another pass for your next event at any time, or choose Institution Pro to run unlimited events for one year." },
  { q: "I bought Standard. Can I add papers and a souvenir later?", a: "Yes. Upgrade that event to Conference Pro and pay only the difference between the two passes. Everything already in the event stays as it is." },
  { q: "Do participants have to pay?", a: "Never. Registering for an event and downloading your certificate is always free." },
  { q: "Can I start free and upgrade later?", a: "Yes. You keep one account. Upgrade or raise your limit any time — your events and designs stay as they are." },
  { q: "What happens if I use all my included certificates?", a: "Standard and Conference Pro include a total number of certificates for that event, with no monthly reset. Certificate Lite and yearly plans use shared monthly allowances. Top up wallet credits for additional certificates. Nothing already issued is affected." },
  { q: "What are AI credits?", a: "Optional helpers that write certificate text or design borders. They use prepaid credits on any plan." },
  { q: "Do I need to be a college or institution?", a: "No. Anyone organizing an event — a teacher, a club, an NGO or a single person — can start free." },
  { q: "Are certificates still valid if I stop my plan?", a: "Yes. Every certificate already given stays genuine and can be checked online forever." },
  { q: "How do I pay?", a: "Pay easily by UPI, card or net banking. Large institutions can also ask us for an invoice." },
];

/** The general ones, for visitors who are new here. */
const HOME = ["Do participants have to pay?", "Can I start free and upgrade later?", "Do I need to be a college or institution?", "Are certificates still valid if I stop my plan?", "Do I need an Event Pass just to issue certificates?", "Which pass should I choose for a full event?", "What are AI credits?", "How do I pay?"];
export const HOME_FAQ = HOME.flatMap((q) => FAQ.filter((f) => f.q === q));
