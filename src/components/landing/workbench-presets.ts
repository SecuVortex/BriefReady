export interface WorkbenchPreset {
  id: string;
  label: string;
  badge: string;
  modeLabel: string;
  category: string;
  starterIdx: number;
  text: string;
  userFlows: string[];
  roles: Array<{ role: string; scope: string }>;
  tables: Array<{ name: string; cols: string }>;
}

export const WORKBENCH_PRESETS: WorkbenchPreset[] = [
  {
    id: "clinic-saas",
    label: "Clinic SaaS (Founder)",
    badge: "Founder Blueprint",
    modeLabel: "Full-Stack SaaS MVP",
    category: "saas",
    starterIdx: 0,
    text: "I want to build a SaaS platform for small clinics where doctors manage appointments, patients book online, get SMS/WhatsApp reminders, and pay consultation fees via UPI or Razorpay. Keep multi-branch analytics for Phase 2. Budget around ₹2,20,000 before Diwali.",
    userFlows: [
      "Patient opens clinic booking URL -> picks doctor & slot -> verifies phone via OTP",
      "Patient pays consultation fee via UPI/Razorpay -> webhook confirms slot",
      "System dispatches WhatsApp/SMS reminder 24h & 2h before visit",
      "Doctor opens daily queue dashboard -> marks visit done & uploads prescription",
    ],
    roles: [
      { role: "Clinic Admin", scope: "Clinic timings, doctors, GST billing, payout ledger" },
      { role: "Doctor", scope: "Own appointment queue, consultation notes, follow-ups" },
      { role: "Patient", scope: "Slot booking, UPI payment receipts, appointment history" },
    ],
    tables: [
      { name: "clinics", cols: "id, name, gstin, upi_vpa, timezone" },
      { name: "appointments", cols: "id, clinic_id, doctor_id, patient_id, slot_at, status" },
      { name: "payments", cols: "id, appointment_id, provider, amount_inr, utr_ref, status" },
    ],
  },
  {
    id: "hinglish-chat",
    label: "WhatsApp Chat (Agency)",
    badge: "Agency Scope Audit",
    modeLabel: "Verified Client Scope",
    category: "web",
    starterIdx: 2,
    text: "Client: Bhai ecommerce site chahiye for ethnic kurtis. Clean and modern design, mobile responsive.\nClient: Need Razorpay UPI checkout + Shiprocket tracking. Budget max 85k INR.\nMe: Native Android app bhi chahiye kya?\nClient: Abhi Android app not needed, only web. Launch before Diwali, feedback by Friday.",
    userFlows: [
      "Shopper browses ethnic kurti catalog -> filters size & fabric -> views zoom gallery",
      "Checkout calculates GST + shipping -> triggers Razorpay UPI intent",
      "Order webhook creates Shiprocket AWB & sends WhatsApp tracking link",
    ],
    roles: [
      { role: "Agency Owner", scope: "Lock confirmed scope, issue ₹ INR quotes, create sign-off link" },
      { role: "Client Reviewer", scope: "Inspect verbatim quotes, answer open doubts, approve kickoff" },
      { role: "Store Manager", scope: "Catalog SKU upload, order dispatch, GST invoice download" },
    ],
    tables: [
      { name: "products", cols: "id, sku, title, price_inr, gst_rate, sizes_json" },
      { name: "orders", cols: "id, customer_phone, subtotal_inr, gst_inr, payment_status" },
      { name: "shipments", cols: "id, order_id, shiprocket_awb, tracking_url" },
    ],
  },
  {
    id: "boutique-d2c",
    label: "Boutique D2C (India)",
    badge: "India Commerce",
    modeLabel: "Commerce Web App",
    category: "web",
    starterIdx: 1,
    text: "Need an online boutique website with size guide, festive lookbook, COD plus UPI payments, and WhatsApp order confirmation. Exact delivery date flexible, no multi-vendor marketplace needed right now.",
    userFlows: [
      "Visitor explores festive lookbook -> checks interactive Indian size guide",
      "Adds garment -> picks COD verification or UPI express checkout",
      "Receives instant WhatsApp order confirmation & invoice PDF",
    ],
    roles: [
      { role: "Boutique Owner", scope: "Lookbook curation, pricing, COD rules, dispatch tracking" },
      { role: "Shopper", scope: "Lookbook browsing, size calculator, COD/UPI order status" },
    ],
    tables: [
      { name: "collections", cols: "id, slug, title, lookbook_media" },
      { name: "cart_orders", cols: "id, pay_mode, total_inr, whatsapp_notified" },
    ],
  },
];

export const PIPELINE_STAGES = [
  {
    id: "engine",
    step: "01",
    title: "Deterministic Verifier",
    latency: "~17 ms offline",
    summary: "Parses raw English, Hindi, and Hinglish WhatsApp exports without any LLM call.",
    contract: "quote === text.slice(start, end) inside client lines only",
    details: [
      "Strips freelancer lines (`Me:`, `Aman:`) before attribution so your own suggestions never sneak in as client commitments.",
      "Distinguishes feedback dates ('feedback by Friday') from launch deadlines, and separates Phase 2 exclusions ('not needed').",
      "Flags ambiguous quality words ('clean', 'modern', 'ASAP') across 12 domain slots.",
    ],
  },
  {
    id: "openui",
    step: "02",
    title: "Auto-Intent OpenUI Stream",
    latency: "~8–18s streamed",
    summary: "Streams interactive Form, Slider, RadioGroup, Chart, and Table components live inside BriefReady Studio.",
    contract: "Single-tool guard + guaranteed OpenUI fallback if upstream times out",
    details: [
      "Automatically distinguishes Founder Blueprint pitches from Agency Client Chat audits — no clunky mode toggle needed.",
      "Renders interactive budget sliders, GST toggles, and clickable @ToAssistant clarification cards directly inside chat.",
      "Pre-normalizes Zod tool inputs so free-tier OpenRouter models never fail mid-stream on null/string coercions.",
    ],
  },
  {
    id: "pricing",
    step: "03",
    title: "India ₹ INR Estimator",
    latency: "< 1 ms pure TS",
    summary: "Computes realistic Indian hourly blends, GST breakdown, and milestone payout schedules.",
    contract: "Single shared source of truth across Studio, Files, and /share/[id]",
    details: [
      "Auto-parses ₹, k, and lakh amounts cleanly while showing min/recommended/max bands + USD conversion.",
      "Splits quotes into 40/30/30 or 50/50 milestone triggers tied to concrete verification gates.",
      "Supports UPI, Razorpay, Instamojo, and Stripe payment rails out of the box.",
    ],
  },
  {
    id: "exports",
    step: "04",
    title: "5 Knowledge Files + ZIP",
    latency: "Instant client pack",
    summary: "Generates project-specific architecture specs, DB tables, RBAC matrices, and coding prompts.",
    contract: "Confirmed scope isolated strictly from Unclear & Excluded items",
    details: [
      "Outputs 5 Markdown docs (`project-brief.md`, `architecture-and-flows.md`, `delivery-roadmap.md`, `clarifying-questions.md`, `coding-starter-prompt.md`).",
      "Packages all 5 files, structured JSON, and branded HTML report into a pure-TS CRC32 `.zip` archive in one click.",
      "Includes branded Print-to-PDF view honoring agency name, accent color, logo mark, and GST/UPI notes.",
    ],
  },
  {
    id: "backend",
    step: "05",
    title: "Role-Scoped Render Backend",
    latency: "HMAC + Postgres",
    summary: "Persists versioned project snapshots, agency branding, and isolated client sign-off links.",
    contract: "Strict owner vs client HMAC-SHA256 role tokens + X-Backend-Secret bridge",
    details: [
      "Runs standalone on Render (`backend/`) with PostgreSQL (`DATABASE_URL`) or atomic local JSON fallback.",
      "Clients on `/share/[id]` receive scoped read + sign-off tokens (`Approve` / `Request Changes`) with zero access to owner notes.",
      "Maintains immutable revision history (`v1`, `v2`), audit trail, and pluggable payment intent hooks.",
    ],
  },
] as const;
