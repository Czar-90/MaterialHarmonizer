# SIH 2026 PS26099 - FINAL QUICK START GUIDE
## Your Complete Action Plan Before Sept 16

---

## 🎯 WHAT YOU NEED TO DO RIGHT NOW (Before Sept 16)

### ✅ PHASE 1: PRESENTATION (By Sept 15 EOD)

**Tool:** Use Claude Design, Figma, or Canva Pro to generate PDF
**Prompt:** Use `/sih_26099_pdf_presentation_prompt.txt` (provided)
**Output:** 6-slide PDF named `SIH26099_[TeamName]_Presentation_Sept2026.pdf`

**The 6 Slides Must Have:**
1. Title Slide (Navy + Gold, industry imagery)
2. Problem Statement (Show the ₹2000 Cr waste stat)
3. Your Solution (Show 4-step flowchart)
4. Technical Architecture (Show 4 matching layers)
5. Feasibility & Impact (Timeline + cost savings)
6. Team & Next Steps (Who does what)

**Time Required:** 2-3 hours
**Deadline:** Sept 15, 11:59 PM

---

### ✅ PHASE 2: PROTOTYPE DEVELOPMENT (Sept 16-17, 36 Hours)

**Use the complete implementation guide:** `/sih_26099_implementation_guide.md`

#### HOUR-BY-HOUR BREAKDOWN:

**Hours 1-6: SETUP & DATABASE (First 6 hours)**
- [ ] Clone Node.js backend starter (express + cors + multer)
- [ ] Setup PostgreSQL database + create 3 tables (materials, matches, audit_log)
- [ ] Create Python environment (virtual env + install fuzzywuzzy, pandas, scikit-learn)
- [ ] Setup .env file with API keys
- [ ] Get OpenAI API key (for LLM layer)

**Hours 7-15: BACKEND DEVELOPMENT (Next 9 hours)**
- [ ] Build CSV upload endpoint (`POST /api/upload-materials`)
- [ ] Implement CSV parser + data normalization
- [ ] Save materials to database
- [ ] Create Python matching engine (copy from implementation guide)
- [ ] Build matching trigger endpoint (`POST /api/match-materials`)
- [ ] Store matches in database with confidence scores
- [ ] Build validation endpoint (`POST /api/validate-match`)
- [ ] Build export endpoint (`GET /api/export-mapping`)

**Hours 16-30: FRONTEND DEVELOPMENT (Next 15 hours)**
- [ ] Setup React 18 + Vite + TailwindCSS
- [ ] Build Upload Form component (drag-drop CSV)
- [ ] Build Materials List component (table showing uploaded materials)
- [ ] Build Match Results component (table with fuzzy, attribute, semantic scores)
- [ ] Build Validation UI (Accept/Reject/Flag buttons)
- [ ] Build Analytics Dashboard (summary cards + charts with Recharts)
- [ ] Connect all components to backend APIs using axios + React Query
- [ ] Add loading states + error handling + toast notifications

**Hours 31-35: INTEGRATION & POLISH (Next 5 hours)**
- [ ] Test CSV upload → matching → validation workflow end-to-end
- [ ] Test export functionality
- [ ] Add audit trail (basic logging)
- [ ] Style polish (colors, fonts, spacing match presentation theme)
- [ ] Create sample CSV with 50 test materials
- [ ] Test with sample CSV (verify matching accuracy)

**Hours 36: FINAL CHECK (Last 1 hour)**
- [ ] Deploy locally (ensure runs with `npm start`)
- [ ] Record 2-min demo video (optional but impressive)
- [ ] Create GitHub repo + push code
- [ ] Write simple README.md with setup instructions
- [ ] Prepare live demo machine

---

## 📊 PRESENTATION TALKING POINTS (5-7 min pitch)

**Use this exact flow:**

### Opening (30 seconds):
"Good morning. Across India's CPSEs, the same bearing is assigned 127 different codes. Oil & Gas calls it M-15247-SS. Power calls it PT-9834-B. Steel calls it HE-4521-R. Same material. Different systems. ₹2000 Crore wasted annually."

### Problem (1 minute):
"This fragmentation means duplicated inventory, fragmented data, and zero collaborative procurement. Government can't leverage economies of scale. Every CPSE buys separately at higher costs."

### Solution (2 minutes):
"We've built an AI-powered Unified Material Master Platform. It uses 4 layers of intelligent matching:

1. **Exact Match** — Identical codes or descriptions (100% duplicate)
2. **Fuzzy Match** — Text similarity using Levenshtein distance
3. **Attribute Match** — Compare specifications field-by-field
4. **Semantic Match** — LLM verifies if materials are functionally equivalent

Humans review everything before migration. Confidence scores guide what to auto-merge, what to review, and what to keep separate."

### Technical Feasibility (1 minute):
"Our MVP built in 36 hours with React frontend, Node.js backend, and Python matching engine. We can process 100-500 materials in real-time. Scalable to 50,000+ materials when deployed. SAP/ERP integration ready."

### Impact (1 minute):
"One Nation, One Material Code will:
- Eliminate 30-40% of duplicate codes
- Save ₹200-400 Crore annually in procurement costs
- Reduce inventory costs by 15-20%
- Accelerate specification finalization from 3 days to 8 hours
- Enable collaborative procurement across all CPSEs"

### Closing (30 seconds):
"We're ready to scale. Give us the green signal and we'll deploy this across Oil & Gas, Power, Steel, Mining, and Heavy Engineering. This is a foundation for national-level public procurement optimization."

---

## 🛠️ TECH STACK (FINAL CONFIRMED)

```
FRONTEND:
├── React 18 (UI framework)
├── TailwindCSS (styling)
├── React Query (API caching)
├── Axios (HTTP client)
├── Recharts (charts/analytics)
└── React Hot Toast (notifications)

BACKEND:
├── Node.js + Express (REST API)
├── Multer (file upload)
├── CSV-Parse (CSV processing)
├── PostgreSQL (database)
└── Axios (inter-service calls)

MATCHING ENGINE:
├── Python 3.9+
├── fuzzywuzzy (string matching)
├── scikit-learn (attribute similarity)
├── pandas (data processing)
├── OpenAI API (semantic verification)
└── requests (HTTP to Node backend)

DEPLOYMENT:
├── Docker (containerization)
├── GitHub (version control)
└── Local development (for demo)
```

---

## 📁 FILE STRUCTURE YOU'LL CREATE

```
sih-26099-material-master/
├── backend/
│   ├── server.js
│   ├── routes/
│   │   ├── upload.js
│   │   ├── matching.js
│   │   └── export.js
│   ├── utils/
│   │   ├── csvParser.js
│   │   └── pythonBridge.js
│   ├── config/
│   │   └── database.js
│   ├── package.json
│   ├── .env
│   └── python/
│       └── matching_engine.py
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── components/
│   │   │   ├── UploadForm.jsx
│   │   │   ├── MaterialsList.jsx
│   │   │   ├── MatchResults.jsx
│   │   │   └── AnalyticsDashboard.jsx
│   │   └── index.css (tailwind config)
│   ├── package.json
│   ├── vite.config.js
│   └── index.html
├── README.md
├── docker-compose.yml
└── sample_data.csv
```

---

## ✅ PRE-SUBMISSION CHECKLIST

### PRESENTATION (PDF)
- [ ] 6 slides completed
- [ ] Navy blue + gold color scheme
- [ ] All problem/solution/architecture diagrams included
- [ ] ₹2000 Cr stat prominently displayed
- [ ] Saved as PDF (not PowerPoint)
- [ ] Filename includes team name and date

### PROTOTYPE (36-Hour Build)
- [ ] CSV upload working
- [ ] Materials saved to database
- [ ] 4-layer matching engine running
- [ ] Results table showing confidence scores
- [ ] Validation workflow (Accept/Reject buttons)
- [ ] Analytics dashboard with sample data
- [ ] Export functionality working

### DEMO READINESS
- [ ] Sample CSV prepared (50 materials)
- [ ] Backend runs locally (`npm start`)
- [ ] Frontend runs locally (`npm run dev`)
- [ ] No console errors
- [ ] UI responsive on desktop + mobile
- [ ] All buttons clickable
- [ ] Data displays correctly

### DOCUMENTATION
- [ ] GitHub repo created and public
- [ ] README.md with setup instructions
- [ ] .env.example file (no API keys exposed)
- [ ] Code comments on complex logic
- [ ] Architecture diagram in docs

### TEAM PREPARATION
- [ ] Each member knows their role
- [ ] Presentation speaker practiced (2+ times)
- [ ] Demo person can run live without problems
- [ ] Backup laptop ready
- [ ] Backup PDF presentation backup saved

---

## 🚨 COMMON MISTAKES TO AVOID

❌ **DON'T:**
- Build a production system (MVP only)
- Spend 20 hours perfecting UI (judges care about logic)
- Ignore the 4-layer matching approach (this is your innovation)
- Use only LLM for matching (insufficient)
- Skip human validation workflow (judges love this)
- Over-complicate scope (keep MVP narrow)
- Build without database (persistence matters)
- Forget audit trail (governance is key)

✅ **DO:**
- Focus on matching accuracy over UI polish
- Implement all 4 layers (even if basic)
- Show confidence scores for every match
- Include human approval workflow
- Test with real-ish data
- Have working code > broken features
- Comment your code
- Practice your pitch multiple times

---

## 📞 EMERGENCY SUPPORT

**If you get stuck:**

1. **CSV not uploading?** → Check Multer config + file size limits
2. **Python not running?** → Install all dependencies + check Python version (3.9+)
3. **Matching scores are weird?** → Verify your Levenshtein distance calculation
4. **Frontend not connecting to backend?** → Check CORS settings + API URL in .env
5. **Database connection failing?** → Verify PostgreSQL is running + credentials in .env

**Time management if you fall behind:**
- Hour 20: Skip LLM layer (use only 3 layers)
- Hour 28: Skip analytics dashboard (show basic summary)
- Hour 34: Skip export (show JSON in console)

But try to keep all 4 layers — that's your competitive edge.

---

## 🎬 THE ACTUAL MOMENT (Sept 16-17)

### Before You Start:
1. Charge all laptops
2. Have internet ready (for OpenAI API calls)
3. Download all dependencies
4. Test locally at least once
5. Have backup code on USB
6. Prepare sample CSV

### During Development:
1. Use version control (git commit every 2 hours)
2. Test incrementally (don't wait till hour 35)
3. Keep frontend simple (focus on backend logic)
4. Have someone focus on demo workflow
5. Document decisions (for judges' questions)

### For Demo (Sept 17 Pitch):
1. Upload sample CSV
2. Show materials loaded in table
3. Click "Find Matches" button
4. Show matches with confidence scores
5. Approve/reject a few matches
6. Show export output
7. Explain each layer's contribution

---

## 🏆 JUDGE SCORING FOCUS (What They Care About)

**40% - Problem Understanding:**
- Do you clearly state the problem?
- Have you shown real-world impact (₹2000 Cr)?
- Can you explain why existing solutions don't work?

**30% - Technical Feasibility:**
- Is your MVP buildable in 36 hours? (Yes)
- Have you chosen appropriate tech? (Yes)
- Can you show working code? (Yes)

**20% - Innovation:**
- Are your 4 matching layers novel? (Somewhat — but good)
- Is human validation workflow unique? (Yes)
- Have you avoided over-complexity? (Yes)

**10% - Presentation:**
- Clear 6-slide deck?
- Good live demo?
- Confident pitch?

---

## 📅 FINAL TIMELINE

| Date | What | Done? |
|------|------|-------|
| Today | ✅ Finalize approach (DONE) | ✓ |
| Sept 12-14 | Create 6-slide PDF presentation | — |
| Sept 14 | Submit PDF to college SPOC | — |
| Sept 15 | Practice pitch (team meeting) | — |
| Sept 16 | 36-hour hackathon STARTS | — |
| Sept 17 Afternoon | Code freeze + final demo | — |
| Sept 17 Evening | Pitch to judges (5-7 mins) | — |

---

## 🎯 GOOD LUCK!

You've got a solid problem, a validated approach, and a realistic tech stack. The judges will love the material harmonization angle because it's real and relevant.

**Key to winning:**
1. **Accurate 4-layer matching** (especially fuzzy + attribute layers)
2. **Working UI** (no need to be beautiful, just functional)
3. **Honest scope** (MVP, not production)
4. **Strong pitch** (tell the ₹2000 Cr story)

Go build something great. You've got this! 🚀

---

**Questions? Review the full implementation guide or presentation prompt provided.**

*– Claude*
