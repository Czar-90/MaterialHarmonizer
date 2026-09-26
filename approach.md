# MatriX: AI-Driven Standardization and Harmonization of Material Codes Across CPSEs

## 1. Background & Problem Statement
Central Public Sector Enterprises (CPSEs) operating in sectors such as Oil & Gas, Power, Steel, Mining, and Heavy Engineering procure and maintain a vast number of similar or functionally equivalent materials. However, the same material may be assigned entirely different material codes, descriptions, specifications, units of measurement, and classifications across different CPSEs.

This fragmentation results in:
* **Duplication** of material masters and inconsistent descriptions.
* **Difficulty** in identifying equivalent materials across organizations.
* **Fragmented** procurement data leading to higher inventory levels.
* **Limited opportunities** for collaborative procurement and demand aggregation.

A unified and intelligent approach is required to standardize, harmonize, and rationalize material master data across all CPSEs.

---

## 2. The Expected Solution
The solution envisages the development of an **AI-powered National Unified Material Master Framework** capable of analyzing material codes, descriptions, specifications, technical parameters, and historical procurement data from multiple CPSEs.

The system must use Artificial Intelligence, Machine Learning, and Natural Language Processing (NLP) techniques to identify identical, duplicate, near-duplicate, and functionally equivalent materials across different ERP/SAP systems. 

### Key Capabilities Required:
1. AI Material Matching & Recommendation
2. Material Standardization & Classification
3. Duplicate / Near-Duplicate Detection
4. Common National Material Code Generation
5. CPSE Code Mapping & Migration Support
6. Material Master Dashboard & Analytics
7. Audit Trail & Governance
8. SAP / ERP Integration

### Expected Impact:
* **'One Nation – One Common Material Code'** for common materials.
* Reduction in duplicate and redundant material codes.
* Improved material master data quality and inventory optimization.
* Reduced procurement cost through demand aggregation.
* Improved inter-CPSE material identification and collaboration.
* Faster procurement and specification finalization.

---

## 3. Our Approach: MatriX

To solve this challenge, we developed **MatriX**, a high-performance, full-stack application that seamlessly bridges modern web technologies with advanced AI techniques. 

### 3.1. Architecture Overview
MatriX is built on a scalable, enterprise-ready architecture:
* **Frontend:** React + Vite utilizing a clean, modern Glassmorphism UI for intuitive user validation and analytics.
* **Backend:** Node.js + Express for high-concurrency API routing, transaction management, and child-process orchestration.
* **Database:** PostgreSQL for structured data storage, maintaining strict schema constraints, transaction rollbacks (`BEGIN`/`COMMIT`), and comprehensive audit logging.
* **AI Engine:** A Python-based matching pipeline utilizing `SpaCy` (NLP), `RapidFuzz` (O(n) candidate blocking), and `SentenceTransformers` (Dense Vector Embeddings).

### 3.2. Data Ingestion & Preprocessing
To handle massive datasets without crashing, MatriX streams CSV uploads directly from disk instead of loading them entirely into memory.
* The system enforces strict validation on required fields (Material Code, Description, CPSE).
* Missing tokens (e.g., `N/A`, `null`, `---`) are cleaned, and data types (e.g., Quantities) are strictly enforced.
* Validated records are bulk-inserted into the PostgreSQL database, logging an audit trail for the ingestion event.

### 3.3. NLP & Text Normalization
Before matching begins, the Python engine normalizes the text to create a standardized baseline:
* **Unit Standardization:** e.g., converting `millimeters` to `mm`, `inches` to `in`.
* **Vocabulary Standardization:** Replacing common variations (e.g., `alternating current` to `ac`).
* **Punctuation & Stop-word Removal:** Removing generic filler words (e.g., `heavy duty`, `industrial`).
* **Token Sorting:** Reordering words alphabetically to handle descriptions written in different orders (e.g., "Ball Bearing 6204" vs. "6204 Bearing Ball").

### 3.4. The 4-Layer Hybrid AI Matching Engine
Rather than relying on a single algorithm, MatriX pushes materials through a sequential 4-layer funnel. The first layer to yield a high-confidence score determines the final match:

1. **Layer 1: Exact Match**
   - Matches materials with identical standardized text or identical original material codes across different CPSEs (Yields 98–100% confidence).
2. **Layer 2: Multi-Metric Fuzzy Match**
   - Generates candidates using RapidFuzz blocking.
   - Computes a composite score using Token Sort, Token Set, WRatio, and Levenshtein Distance.
   - Applies a **Cross-Category Penalty** (e.g., ensuring a "Valve" does not fuzzily match a "Bearing").
3. **Layer 3: Engineering Attribute Rules**
   - Extracts specific numerical dimensions (e.g., `50x50x5`) and units (e.g., `5kg`, `220v`).
   - If any extracted attribute explicitly contradicts (e.g., `5kg` vs `10kg`), the match is heavily penalized or aborted, regardless of textual similarity.
4. **Layer 4: Deep Semantic AI (BGE + SpaCy Guard)**
   - Converts descriptions into dense vector embeddings using the `BAAI/bge-base-en-v1.5` model to calculate Cosine Similarity.
   - **SpaCy Guard:** To prevent the AI from being fooled by shared adjectives, SpaCy extracts the "Root Noun" of the sentence. If the root nouns differ (e.g., Steel *Pipe* vs. Steel *Plate*), the system applies a massive `-40%` penalty to reject the false positive.

### 3.5. Common National Material Code (NMC) Generation
For every successful match pair, MatriX dynamically generates a standardized code following a strict schema: `NMC-[CATEGORY]-[SPEC]-[SEQ]`.
* **Category:** Dynamically extracted (e.g., `BRG` for Bearing, `VLV` for Valve).
* **Spec:** Extracts the most meaningful alphanumeric identifier (e.g., `6204Z`).
* **Sequence:** An auto-incrementing numerical ID.
* *Example:* `NMC-BRG-6204Z-001`

### 3.6. AI Resolution & Human-in-the-Loop Validation
MatriX does not blindly overwrite data. All AI recommendations are routed to a **Resolution Dashboard**:
* Matches scoring `≥ 90%` are flagged as highly confident (ready for auto-merge).
* Matches scoring `70% - 89%` are flagged for human review.
* Users can view the source materials side-by-side with the AI's reasoning, match layer, and proposed NMC code, allowing them to explicitly **Approve** or **Reject** the mapping.

### 3.7. Analytics & Governance
The platform features a live dashboard utilizing Recharts to visualize:
* Real-time matching progress and system health.
* Material distribution by CPSE.
* Confidence score distribution across all matches.
* Estimated financial impact and cost savings through demand aggregation. 
* A complete PostgreSQL-backed audit trail tracks every ingestion, AI match generation, and human approval decision.
