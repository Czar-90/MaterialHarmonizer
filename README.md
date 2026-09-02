<div align="center">

<img src="https://img.shields.io/badge/SIH%202026-PS26099-FFD700?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0id2hpdGUiIGQ9Ik0xMiAyTDkgOUgyTDcgMTRMNSAyMUwxMiAxN0wxOSAyMUwxNyAxNEwyMiA5SDE1TDEyIDJaIi8+PC9zdmc+" alt="SIH 2026" />
<img src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react" alt="React 18" />
<img src="https://img.shields.io/badge/Node.js-18-339933?style=for-the-badge&logo=node.js" alt="Node.js" />
<img src="https://img.shields.io/badge/Python-3.9+-3776AB?style=for-the-badge&logo=python" alt="Python" />
<img src="https://img.shields.io/badge/PostgreSQL-14-336791?style=for-the-badge&logo=postgresql" alt="PostgreSQL" />
<img src="https://img.shields.io/badge/TailwindCSS-3-06B6D4?style=for-the-badge&logo=tailwind-css" alt="Tailwind" />

# 🔗 MaterialHarmonizer

### **One Nation, One Material Code**
*AI-Driven Material Code Harmonization Platform for India's CPSEs*

**Smart India Hackathon 2026 · Problem Statement PS26099**

</div>

---

## 📌 Problem Statement

Across India's Central Public Sector Enterprises (CPSEs) — Oil & Gas, Power, Steel, Mining, Heavy Engineering — the **same physical item is catalogued under dozens of different codes**. One bearing might be:

- `M-15247-SS` in Oil & Gas
- `PT-9834-B` in the Power sector
- `HE-4521-R` in Heavy Engineering

This fragmentation causes:
- 🏦 **₹2000+ Crore** wasted annually in duplicated procurement
- 📦 Inflated inventories with identical items ordered separately
- 🚫 Zero collaborative procurement across sectors
- ⏱ Specification finalization taking 3+ days per category

---

## 💡 Our Solution

**MaterialHarmonizer** is an AI-powered web platform that intelligently identifies and harmonizes material codes across CPSEs using a **4-layer matching engine**, enabling:

- ✅ Real-time cross-CPSE duplicate detection
- ✅ Human-in-the-loop validation workflow
- ✅ Confidence-scored match recommendations
- ✅ SAP/ERP-ready export for migration
- ✅ Full audit trail for governance

---

## 🧠 4-Layer Matching Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                   MATCHING PIPELINE                         │
├─────────────────────────────────────────────────────────────┤
│  Layer 1: EXACT MATCH (100%)                               │
│           Identical codes or normalized descriptions        │
│           across different CPSEs                            │
├─────────────────────────────────────────────────────────────┤
│  Layer 2: FUZZY MATCH (85%+)                               │
│           Levenshtein token-set ratio via fuzzywuzzy        │
│           Handles word-order and abbreviation differences   │
├─────────────────────────────────────────────────────────────┤
│  Layer 3: ATTRIBUTE MATCH (80%+)                           │
│           Numeric specification comparison (5% tolerance)   │
│           "10mm" = "10 millimeters" = "0.01m"              │
├─────────────────────────────────────────────────────────────┤
│  Layer 4: SEMANTIC MATCH (optional, OpenAI GPT)            │
│           LLM checks functional equivalence                 │
│           "Are these two materials the same thing?"        │
└─────────────────────────────────────────────────────────────┘
```

### Confidence-to-Action Mapping

| Score | Action | Meaning |
|-------|--------|---------|
| ≥ 90% | 🟢 **Auto Merge** | High confidence — safe to merge automatically |
| 75–89% | 🟡 **Human Review** | Reviewer must Approve / Reject / Flag |
| < 75% | ⚪ **Keep Separate** | Likely different materials |

---

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│              FRONTEND (React 18 + Vite + TailwindCSS)       │
│  • CSV Upload (drag & drop)    • Match Results Table        │
│  • Materials Viewer            • Validation Workflow        │
│  • Analytics Dashboard         • JSON/CSV Export            │
└─────────────────────┬───────────────────────────────────────┘
                      │ REST API (axios)
┌─────────────────────▼───────────────────────────────────────┐
│              BACKEND (Node.js + Express)                    │
│  POST /api/upload-materials   GET  /api/matches             │
│  POST /api/match-materials    POST /api/validate-match      │
│  GET  /api/export-mapping     GET  /api/stats               │
└────────────────┬────────────────────┬───────────────────────┘
                 │ child_process      │ pg pool
┌────────────────▼────────────┐  ┌───▼────────────────────────┐
│  PYTHON MATCHING ENGINE     │  │  POSTGRESQL DATABASE       │
│  matching_engine.py         │  │  • materials               │
│  4-layer MaterialMatcher    │  │  • matches                 │
│  fuzzywuzzy + sklearn       │  │  • audit_log               │
└─────────────────────────────┘  └────────────────────────────┘
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18, Vite 4, TailwindCSS 3, Recharts, React Query, Axios, Lucide React |
| **Backend** | Node.js 18, Express 4, Multer, csv-parse, CORS |
| **Matching** | Python 3.9+, fuzzywuzzy, scikit-learn, pandas, requests |
| **Database** | PostgreSQL 14+ (with in-memory fallback for demos) |
| **Infra** | Docker, Docker Compose, GitHub |

---

## 📁 Project Structure

```
MaterialHarmonizer/
├── backend/
│   ├── server.js                  ← Express app + routes
│   ├── routes/
│   │   ├── upload.js              ← POST /api/upload-materials
│   │   ├── matching.js            ← POST /api/match-materials
│   │   ├── validation.js          ← POST /api/validate-match
│   │   └── export.js              ← GET  /api/export-mapping
│   ├── utils/
│   │   ├── csvParser.js           ← CSV parsing & normalization
│   │   ├── pythonBridge.js        ← Node → Python IPC
│   │   └── memoryStore.js         ← In-memory DB fallback
│   ├── config/
│   │   └── database.js            ← PostgreSQL pool + schema init
│   ├── python/
│   │   ├── matching_engine.py     ← 4-layer AI matcher
│   │   └── requirements.txt
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx                ← Step-based navigation
│   │   ├── components/
│   │   │   ├── UploadForm.jsx     ← Drag-drop CSV upload
│   │   │   ├── MaterialsList.jsx  ← Sortable materials table
│   │   │   ├── MatchResults.jsx   ← Match table + validation
│   │   │   ├── AnalyticsDashboard.jsx ← Charts & stats
│   │   │   └── ValidationDashboard.jsx ← Human review cards
│   │   ├── hooks/
│   │   │   ├── useMatchingAPI.js  ← React Query hooks
│   │   │   └── useFileUpload.js   ← Upload + matching pipeline
│   │   └── utils/
│   │       └── formatters.js      ← Score, currency, label formatters
│   ├── Dockerfile
│   └── package.json
├── sample_data.csv                ← 50 test materials across CPSEs
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## 🚀 Quick Start

### Option A: Local Development (Recommended for Demo)

#### Prerequisites
- Node.js 18+
- Python 3.9+
- PostgreSQL 14+ (optional — app falls back to in-memory if DB unavailable)

#### 1. Clone & Configure

```bash
git clone https://github.com/Xploit-Ghost/MaterialHarmonizer.git
cd MaterialHarmonizer

# Copy environment config
cp .env.example backend/.env
# Edit backend/.env if you have PostgreSQL running
```

#### 2. Install Python Dependencies

```bash
cd backend/python
pip3 install -r requirements.txt
cd ../..
```

#### 3. Start Backend

```bash
cd backend
npm install
npm run dev        # Starts on http://localhost:5000
```

#### 4. Start Frontend (in a new terminal)

```bash
cd frontend
npm install
npm run dev        # Opens http://localhost:5173
```

#### 5. Test with Sample Data
- Open [http://localhost:5173](http://localhost:5173)
- Upload `sample_data.csv` from the repo root
- Watch the 4-layer engine find matches
- Approve / Reject matches in the Validation tab
- Export results as JSON or CSV

---

### Option B: Docker Compose (One-command start)

```bash
# Add your OpenAI API key (optional for Layer 4)
echo "OPENAI_API_KEY=sk-your-key" > .env

# Build and launch all services
docker-compose up --build

# App available at:
#   Frontend: http://localhost:5173
#   Backend:  http://localhost:5000
#   API docs: http://localhost:5000/api/health
```

---

## 📡 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/upload-materials` | Upload CSV, returns parsed materials |
| `POST` | `/api/match-materials` | Trigger Python matching engine |
| `GET`  | `/api/matches` | List matches (filter by `?status=pending`) |
| `POST` | `/api/validate-match` | Approve / Reject / Flag a match |
| `GET`  | `/api/export-mapping` | Download mapping file (`?format=json|csv`) |
| `GET`  | `/api/stats` | Dashboard statistics |
| `GET`  | `/api/audit-log` | Audit trail entries |
| `GET`  | `/api/health` | Health check |

### CSV Format

```csv
Material_Code,Description,CPSE,Specifications,UOM,Qty,Supplier
M-15247-SS,Roller Bearing 10mm Steel,Oil & Gas,"Diameter: 10mm, Width: 5mm",Piece,500,Bharat Steel Corp
```

**Required columns:** `Material_Code`, `Description`  
**Optional columns:** `CPSE`, `Specifications`, `UOM`, `Qty`, `Supplier`

---

## 📊 Expected Impact

| Metric | Conservative | Optimistic |
|--------|-------------|------------|
| Duplicate codes eliminated | 25–30% | 35–40% |
| Annual procurement savings | ₹200 Crore | ₹400 Crore |
| Inventory reduction | 15% | 20% |
| Spec finalization time | 8 hours | 4 hours |
| CPSEs covered | 5 | 12+ |

---

## 🔐 Security & Governance

- **Human validation** required before any merge (no blind auto-migration)
- **Full audit trail** — every action logged with timestamp and reviewer
- **No secrets in repo** — `.env.example` template only
- **Role-based** reviewer field on all validation actions
- **Confidence scoring** prevents low-quality matches from auto-merging

---

## 📋 Environment Variables

Copy `.env.example` to `backend/.env` and configure:

```bash
PORT=5000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/material_master
OPENAI_API_KEY=sk-...       # Optional: enables Layer 4 semantic matching
PYTHON_PATH=python3          # Path to Python executable
FRONTEND_URL=http://localhost:5173
```

---

## 🤝 Contributing

This project was built for **SIH 2026 (36-hour hackathon)**. Contributions welcome!

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit changes: `git commit -m 'feat: add your feature'`
4. Push & open a PR

---

## 📜 License

MIT License — see [LICENSE](LICENSE) for details.

---

<div align="center">

**Built with ❤️ for Smart India Hackathon 2026**

*Turning fragmented CPSE procurement data into unified intelligence*

[![GitHub](https://img.shields.io/badge/GitHub-Xploit--Ghost-181717?style=flat&logo=github)](https://github.com/Xploit-Ghost/MaterialHarmonizer)

</div>
