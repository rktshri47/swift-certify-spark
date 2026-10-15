# CerGeMA Connect

# MISSION: BUILD "CerGeMA" (Smart Events, Instant Certificates) - v6.0 Production Platform

Build a high-performance, mobile-first Progressive Web App (PWA) with Trusted Web Activity (TWA) readiness for automated event registration, dual-channel OTP gate check-in, offline volunteer QR verification, and client-side bilingual certificate rendering.

## 1. TECH STACK & SYSTEM ARCHITECTURE
- Frontend: React 18+, Vite, TypeScript, Tailwind CSS, Shadcn UI, Lucide Icons.
- Routing: React Router v6 with strict code-splitting and dynamic imports (`React.lazy`).
- Backend/DB: Supabase (PostgreSQL 15+, Row Level Security, Edge Functions, Realtime).
- Client Rendering: HTML5 Canvas 2D API, WebGL fallback, dynamic SVG rasterization, client-side jsPDF.
- Offline Storage: IndexedDB via Dexie.js (for offline volunteer gate verification).
- Auth & OTP: Supabase Auth + Edge Functions dispatching parallel Dual-OTP (SMS/WhatsApp via MSG91/WhatsApp Cloud API + Email via Postmark/SendGrid).
- Payments: Geo-aware routing (Razorpay for domestic INR/UPI, Stripe for international USD/EUR).

---

## 2. DATABASE SCHEMA (SUPABASE POSTGRESQL DDL)

Execute the following SQL script to set up all tables, relations, indexes, and RLS policies:

```sql
-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Platform Master Global Settings (Super Admin Controlled)
CREATE TABLE platform_settings (
  id VARCHAR PRIMARY KEY DEFAULT 'global_config',
  credit_to_inr_rate NUMERIC(5,2) DEFAULT 1.00,
  credit_recharge_packs JSONB DEFAULT '[
    {"amount_inr": 500, "credits": 450, "bonus_label": ""},
    {"amount_inr": 1000, "credits": 1000, "bonus_label": "Popular"},
    {"amount_inr": 5000, "credits": 6250, "bonus_label": "25% Extra Bonus"}
  ]'::jsonb,
  default_free_tier_monthly_quota INT DEFAULT 100,
  default_pay_per_event_quota INT DEFAULT 1000,
  default_institutional_pro_quota INT DEFAULT 15000,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Organizations / Multi-Tenant Profiles
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  tier VARCHAR(50) DEFAULT 'free_community', -- 'free_community', 'pay_per_event', 'institutional_pro', 'enterprise'
  logo_url TEXT,
  primary_email VARCHAR(255) NOT NULL,
  primary_mobile VARCHAR(20) NOT NULL,
  wallet_balance_credits NUMERIC(10,2) DEFAULT 0.00,
  custom_certificate_quota INT DEFAULT NULL,
  custom_rate_per_credit NUMERIC(5,2) DEFAULT NULL,
  white_label_domain VARCHAR(255) DEFAULT NULL,
  is_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Events Table (with Turnkey Micro-Website CMS fields)
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(150) UNIQUE NOT NULL,
  event_type VARCHAR(50) DEFAULT 'in_person', -- 'in_person', 'virtual', 'hybrid'
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  venue_name TEXT,
  venue_map_url TEXT,
  virtual_meeting_url TEXT,
  description_bilingual JSONB DEFAULT '{"en": "", "hi": ""}'::jsonb,
  rules_and_guidelines TEXT,
  attachment_pdf_url TEXT,
  co_hosts JSONB DEFAULT '[]'::jsonb,
  sponsors JSONB DEFAULT '[]'::jsonb,
  event_page_content JSONB DEFAULT '{
    "show_speakers": false,
    "speakers": [],
    "show_schedule": false,
    "schedule": [],
    "show_downloads": true,
    "video_teaser_url": ""
  }'::jsonb,
  is_registration_open BOOLEAN DEFAULT TRUE,
  is_completed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Certificate Templates & Dynamic Field Mapping Coordinates
CREATE TABLE certificate_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  orientation VARCHAR(20) DEFAULT 'landscape', -- 'landscape' (297x210mm) or 'portrait' (210x297mm)
  background_image_url TEXT NOT NULL,
  canvas_schema JSONB NOT NULL DEFAULT '{
    "dimensions": {"width": 1754, "height": 1240},
    "fields": {
      "recipient_name": {"x": 877, "y": 620, "fontSize": 48, "fontFamily": "Noto Sans Devanagari", "color": "#1e293b", "align": "center"},
      "secondary_text": {"x": 877, "y": 700, "fontSize": 24, "fontFamily": "Noto Sans", "color": "#475569", "align": "center"},
      "qr_code": {"x": 1500, "y": 1000, "size": 140},
      "signature_1": {"x": 300, "y": 1050, "width": 180, "height": 70, "url": ""},
      "signature_2": {"x": 877, "y": 1050, "width": 180, "height": 70, "url": ""},
      "signature_3": {"x": 1400, "y": 1050, "width": 180, "height": 70, "url": ""}
    }
  }'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Universal Participants & Lifelong Credentials
CREATE TABLE participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES events(id) ON DELETE CASCADE,
  certificate_id VARCHAR(20) UNIQUE NOT NULL, -- Permanent Token: e.g. CGM-2026-X8K9P
  user_type VARCHAR(50) DEFAULT 'student', -- 'student', 'professional', 'delegate', 'volunteer'
  name_english VARCHAR(255) NOT NULL,
  name_devanagari VARCHAR(255),
  mobile_number VARCHAR(20) NOT NULL,
  email VARCHAR(255) NOT NULL,
  organization_or_school VARCHAR(255),
  designation_or_grade VARCHAR(100),
  apaar_id VARCHAR(50) DEFAULT NULL,
  checkin_status BOOLEAN DEFAULT FALSE,
  checkin_timestamp TIMESTAMPTZ DEFAULT NULL,
  checkin_operator_id UUID DEFAULT NULL,
  certificate_hash_sha256 VARCHAR(64) DEFAULT NULL,
  feedback_rating INT DEFAULT NULL,
  feedback_text TEXT DEFAULT NULL,
  is_locked BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_event_mobile UNIQUE (event_id, mobile_number)
);

-- Indexes for sub-second retrieval
CREATE INDEX idx_participant_lookup ON participants(mobile_number, certificate_id, email);
CREATE INDEX idx_participant_event ON participants(event_id);

-- 6. Audit Trail & Verification Logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES events(id) ON DELETE CASCADE,
  action VARCHAR(100) NOT NULL,
  performed_by VARCHAR(255) NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE certificate_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Public can read active events and verify certificates
CREATE POLICY "Public read open events" ON events FOR SELECT USING (is_registration_open = TRUE OR is_completed = TRUE);
CREATE POLICY "Public verify participants" ON participants FOR SELECT USING (true);
CREATE POLICY "Public insert registration" ON participants FOR INSERT WITH CHECK (true);
```

### 3. CORE CLIENT RENDERING PIPELINE (REACT + CANVAS)
Create src/components/CertificateRenderer.tsx using zero-server compute. It renders directly into the local DOM canvas and exports a 300 DPI PDF or PNG artifact:
```tsx
import React, { useRef } from 'react';
import QRCode from 'qrcode';
import jsPDF from 'jspdf';

interface RenderProps {
  templateUrl: string;
  canvasSchema: any;
  participant: {
    certificateId: string;
    nameEnglish: string;
    nameDevanagari?: string;
    orgOrSchool?: string;
    citationText: string;
  };
  secretSalt: string;
}

export const CertificateRenderer: React.FC<RenderProps> = ({
  templateUrl,
  canvasSchema,
  participant,
  secretSalt,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const generateDigest = async (data: string): Promise<string> => {
    const msgUint8 = new TextEncoder().encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  };

  const renderAndDownloadPDF = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bgImage = new Image();
    bgImage.crossOrigin = 'anonymous';
    bgImage.src = templateUrl;

    bgImage.onload = async () => {
      // 300 DPI dimensions (Landscape: 3508 x 2480, Scale: 2x canvas)
      canvas.width = canvasSchema.dimensions.width;
      canvas.height = canvasSchema.dimensions.height;

      // 1. Draw Background
      ctx.drawImage(bgImage, 0, 0, canvas.width, canvas.height);

      // 2. Bilingual Text Rendering (Noto Typography)
      ctx.fillStyle = canvasSchema.fields.recipient_name.color || '#0f172a';
      ctx.textAlign = 'center';
      
      const displayName = participant.nameDevanagari 
        ? `${participant.nameEnglish} (${participant.nameDevanagari})`
        : participant.nameEnglish;

      ctx.font = `bold ${canvasSchema.fields.recipient_name.fontSize}px 'Noto Sans Devanagari', 'Segoe UI', sans-serif`;
      ctx.fillText(displayName, canvasSchema.fields.recipient_name.x, canvasSchema.fields.recipient_name.y);

      // 3. Dynamic QR Code with Hash Binding
      const verificationUrl = `https://cergema.mangalhands.com/verify/${participant.certificateId}`;
      const qrDataUrl = await QRCode.toDataURL(verificationUrl, { margin: 1, width: canvasSchema.fields.qr_code.size });
      const qrImage = new Image();
      qrImage.src = qrDataUrl;
      
      qrImage.onload = async () => {
        ctx.drawImage(qrImage, canvasSchema.fields.qr_code.x, canvasSchema.fields.qr_code.y);

        // 4. Compute SHA-256 Digest
        const rawPayload = `${participant.certificateId}|${participant.nameEnglish}|${participant.citationText}|${secretSalt}`;
        const sha256Digest = await generateDigest(rawPayload);

        // Render micro-hash along canvas bottom border for forensic inspection
        ctx.font = "12px 'Consolas', monospace";
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'right';
        ctx.fillText(`VERIFIED SECURE HASH: ${sha256Digest.slice(0, 32)}...`, canvas.width - 60, canvas.height - 30);

        // 5. Direct jsPDF Client Download
        const imgData = canvas.toDataURL('image/png', 1.0);
        const pdf = new jsPDF({
          orientation: canvasSchema.orientation || 'landscape',
          unit: 'px',
          format: [canvas.width, canvas.height],
        });
        pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
        pdf.save(`Certificate_${participant.certificateId}.pdf`);
      };
    };
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <canvas ref={canvasRef} className="max-w-full h-auto border shadow-lg rounded-md" />
      <button 
        onClick={renderAndDownloadPDF}
        className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow transition-all duration-150">
        Download 300 DPI Official Certificate
      </button>
    </div>
  );
};
```

### 4. OFFLINE-FIRST PWA SCANNER (INDEXEDDB CACHING)
Implement src/lib/offlineScanner.ts to support offline gate check-ins in low-connectivity areas (auditoriums/sports grounds):
```typescript
import Dexie, { Table } from 'dexie';

export interface CachedParticipant {
  id: string;
  certificateId: string;
  name: string;
  mobile: string;
  checkinStatus: boolean;
  synced: boolean;
}

class EventDatabase extends Dexie {
  participants!: Table<CachedParticipant, string>;

  constructor() {
    super('CerGeMA_Offline_DB');
    this.version(1).stores({
      participants: 'certificateId, mobile, checkinStatus, synced'
    });
  }
}

export const db = new EventDatabase();

// Sync down entire roster prior to gate entry opening
export const precacheEventRoster = async (roster: CachedParticipant[]) => {
  await db.participants.bulkPut(roster.map(p => ({ ...p, synced: true })));
};

// Zero-Latency Local Optical Verification (< 100ms)
export const processGateCheckin = async (scannedToken: string): Promise<{ success: boolean; message: string }> => {
  const record = await db.participants.get(scannedToken);
  if (!record) {
    return { success: false, message: 'Invalid or Unregistered Badge' };
  }
  if (record.checkinStatus) {
    return { success: false, message: `Already Checked In: ${record.name}` };
  }

  await db.participants.update(scannedToken, { checkinStatus: true, synced: false });
  return { success: true, message: `Welcome, ${record.name}!` };
};
```

### 5. DUAL-CHANNEL SIMULTANEOUS AUTHENTICATION WORKFLOW
In supabase/functions/dispatch-dual-otp/index.ts:
 * Receive event_id, mobile_number, and email.
 * Generate a cryptographically secure 4-digit code using crypto.getRandomValues().
 * Dispatch concurrently via:
   * Cellular SMS/WhatsApp API (e.g. MSG91 / WhatsApp Cloud API).
   * Transactional Email (e.g. Postmark / SendGrid).
 * Store in table temp_otp_cache with a 10-minute expiry time-to-live (TTL = 600s).
 * Return HTTP 200 with { dispatched: true }.

### 6. TURNKEY EVENT WEB PAGE CMS & EMBEDDABLE WIDGET ROUTING
 * Auto-generated Landing Pages:
   * Dynamic route: /events/:slug
   * Content: Hero Banner, Bilingual Description, Speaker Profiles, Session Timeline, Downloadable PDF Guidelines, and Dynamic Registration Box.
   * Post-Event State: When events.is_completed = true, the page automatically switches to a prominent "Download Certificate" portal.
 * Embeddable Widget:
   * Route: /embed/events/:slug
   * Clean, borderless, responsive layout designed to be embedded in an external institution's website via an iframe.

### 7. CRITICAL EXECUTION INSTRUCTIONS
 * Build the public download portal at /download with sub-1.2 second hydration on 3G connections. Avoid large initial bundles.
 * Enforce direction: rtl automatically if Arabic scripts are selected.
 * Configure the Super Admin panel to allow real-time sliders for Tier Quotas, Wallet Exchange Rates, and client-level quota overrides.
 * Adhere strictly to the clean Shadcn UI aesthetic: modern cards, clear typography, dark mode support, and a thumb-accessible fixed bottom bar for mobile viewports.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://swift-certify-spark.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/ba319486-b8e0-4a08-bab4-54d5c6e80ea2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
