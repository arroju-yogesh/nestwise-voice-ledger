# VoiceLedger – Voice-First AI Financial Assistant

## 1. Problem & Solution

**Problem:** Millions of Indian households, kirana shopkeepers, and street vendors manage finances manually using notebooks, calculators, or scattered digital records. They lack:
- Simple tools to record daily income and expenses by voice
- Visibility into spending patterns to save and budget better
- A way to track business profits without accounting knowledge
- Shared financial views for families and business partners

**Solution:** VoiceLedger is a voice-first AI-powered financial assistant that lets users simply **talk about their money**. No forms, no manual entries. Users tap the mic, speak naturally ("I spent 500 rupees on groceries and 200 on milk today"), and AI extracts structured transactions with confirmation before saving.

---

## 2. Target Users & Market Potential

**Primary Users:**
1. **Households** - Individuals and families tracking daily income/expenses
2. **Kirana Shopkeepers** - Daily sales, purchases, supplier payments, operating expenses

**Market Size:**
- India has 80+ million small businesses (kirana shops, street vendors)
- 500+ million households tracked manually for finances
- Combined potential: 100+ million users

**User Journey:**
- Personal Mode: Salary, groceries, bills, EMI tracking
- Business Mode: Daily sales, inventory purchases, profit estimation
- Family Mode: Shared groups with member-wise expense tracking

---

## 3. Dependencies & Fallback Strategies

**Core Dependencies:**
- **Speech Recognition** (Web Speech API) - Native browser API, works offline-first
- **AI Transaction Extraction** - Rule-based NLP (zero cost, no API dependencies)
- **Supabase** - Database, authentication, real-time updates

**Cost & Availability Strategy:**
1. **Speech Recognition**: Uses browser-native SpeechRecognition API (no cost, works offline)
   - Fallback to manual text input when microphone unavailable
   - Graceful error messages for permission issues

2. **Transaction Parsing**: Free keyword-based rules in `voice-parse.ts`
   - No external AI APIs = zero ongoing costs
   - Supports Hindi-English mixed speech (bijli, paani, tankhwah, etc.)

3. **Database**: Supabase (PostgreSQL with Row Level Security)
   - If Supabase goes down: App shows "Database unavailable" with cached data warning
   - RLS policies ensure data privacy without application-level auth

**Business Continuity:**
- All transaction logic runs client-side first
- Data syncs to Supabase when available
- Persistent local storage via browser IndexedDB for offline use

---

## 4. Launch Plan & Growth Strategy

**Phase 1: Pilot (Months 1-2)**
- Target 1,000 users through:
  - WhatsApp groups of kirana shopkeepers in Mumbai
  - Family savings WhatsApp communities
- Collect feedback on voice accuracy in Indian accents
- Achieve 80% voice transaction capture, 95% amount accuracy after confirmation

**Phase 2: Regional Expansion (Months 3-4)**
- Add support for Hinglish, Telugu-English, Tamil-English
- Partner with local microfinance institutions
- Target 10,000 active users

**Phase 3: Business Network (Months 5-6)**
- Group features for business partnerships
- Integration with UPI for payment verification
- Target 50,000 active users

**Key Metrics:**
- Active users (daily/weekly/monthly)
- Voice transactions saved successfully
- User retention (repeat usage)
- Time saved vs manual entry (target: 50% reduction)

---

## Technical Architecture

```
┌─────────────────┐     ┌─────────────────┐
│   Voice Input   │────▶│  Speech-to-Text │ (Web Speech API)
└─────────────────┘     └─────────────────┘
                                │
                                ▼
┌─────────────────┐     ┌─────────────────┐
│   Keyword Rules │────▶│ Transaction     │ (No AI cost)
│  (Hindi/English)│     │ Extraction      │
└─────────────────┘     └─────────────────┘
                                │
                                ▼
┌─────────────────┐     ┌─────────────────┐
│   User        ◄─Confirm──► Save (Supabase)
│   Confirmation │
└─────────────────┘
```

---

## Why Now?

- 700M smartphone users in India speak Hinglish naturally
- Banks are digitizing; users need simple personal finance tools
- MSME sector is growing but underserved by fintech
- Voice-first removes literacy and UI barriers

---

*VoiceLedger: Don't make people learn accounting. Let them simply talk about their money.*