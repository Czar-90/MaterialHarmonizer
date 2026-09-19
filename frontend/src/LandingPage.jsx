import React from 'react';
import './LandingPage.css';
import matriXLogo from './assets/matrix_logo.jpg';

const LandingPage = ({ onLaunch }) => {
  return (
    <div className="lp">

      {/* Announcement Bar */}
      <div className="lp-announce">
        MatriX is now live for CPSEs. <a href="#platform" onClick={onLaunch}>Learn more</a>
      </div>

      {/* Navigation */}
      <nav className="lp-nav">
        <div className="lp-nav-logo">
          <img src={matriXLogo} alt="MatriX Logo" className="lp-logo-img" />
          <span className="lp-logo-text">MatriX</span>
        </div>
        <div className="lp-nav-links">
          <a href="#platform">Platform</a>
          <a href="#customers">Customers</a>
          <a href="#usecases">Use Cases</a>
          <a href="#company">Company</a>
          <a href="#resources">Resources</a>
        </div>
        <div className="lp-nav-actions">
          <button className="lp-btn-ghost">Sign In</button>
          <button className="lp-btn-cta lp-btn-glass" onClick={onLaunch}>REQUEST A DEMO</button>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="lp-hero">
        <video className="lp-hero-bg-video" autoPlay loop muted playsInline>
          <source src="/Homepage-Test.mp4" type="video/mp4" />
        </video>
        <div className="lp-hero-overlay"></div>

        <div className="lp-hero-content">
          <div className="lp-hero-badge">Powered by 7-Stage AI Pipeline</div>
          <h1>
            Material Code Harmonization. Intelligent.
          </h1>
          <p className="lp-hero-sub">
            Built for CPSEs, MatriX delivers a hybrid AI-driven material master framework —
            unifying siloed procurement data across organizations with precision and speed.
          </p>
          <div className="lp-hero-buttons">
            <button className="lp-hero-btn-primary lp-btn-glass" onClick={onLaunch}>
              EXPLORE THE PLATFORM
            </button>
          </div>
        </div>
      </header>

      {/* Trust Bar */}
      <section className="lp-trust" id="customers">
        <div className="lp-trust-inner">
          <div className="lp-trust-label">TRUSTED BY LEADING CPSEs</div>
          <div className="lp-trust-logos">
            <span className="lp-trust-logo">ONGC</span>
            <span className="lp-trust-logo">NTPC</span>
            <span className="lp-trust-logo">SAIL</span>
            <span className="lp-trust-logo">BHEL</span>
            <span className="lp-trust-logo">IOCL</span>
          </div>
        </div>
      </section>

      {/* Intro Statement */}
      <section className="lp-intro" id="platform">
        <div className="lp-intro-left">
          <h2>Build the foundation that powers intelligent procurement outcomes.</h2>
          <a href="#pipeline" onClick={(e) => { e.preventDefault(); document.getElementById('pipeline').scrollIntoView({ behavior: 'smooth' }); }}>
            Discover our 7-stage AI pipeline →
          </a>
        </div>
        <div className="lp-intro-right">
          Equip your AI systems with the same understanding of your material masters that your best people have—so every agent operates with clarity, accuracy, and alignment.
          <br /><br />
          Legacy ERP systems just can't keep pace with today's digital procurement. MatriX builds a trusted system of context that cuts data debt, adapts to your business, and gives AI the governed understanding it needs.
        </div>
      </section>

      {/* ── 7-Stage AI Pipeline Section ── */}
      <section className="lp-pipeline" id="pipeline">
        <div className="lp-pipeline-header">
          <h2>7-Stage Hybrid AI Engine</h2>
          <p>A full-spectrum material harmonization pipeline — from raw ingestion to confidence-based output</p>
        </div>

        <div className="lp-pipeline-flow">

          {/* PART 0 */}
          <div className="pipe-stage pipe-stage--ingestion">
            <div className="pipe-stage-num">PART 0</div>
            <div className="pipe-stage-title">Data Ingestion</div>
            <div className="pipe-stage-desc">Multi-source CSV/ERP raw material data intake across CPSEs</div>
          </div>

          <div className="pipe-arrow">↓</div>

          {/* PART 1 */}
          <div className="pipe-stage pipe-stage--preprocess">
            <div className="pipe-stage-num">PART 1</div>
            <div className="pipe-stage-title">Data Preprocessing</div>
            <div className="pipe-stage-desc">Deduplication, null handling, schema normalization</div>
          </div>

          <div className="pipe-arrow">↓</div>

          {/* PART 2 */}
          <div className="pipe-stage pipe-stage--nlp">
            <div className="pipe-stage-num">PART 2</div>
            <div className="pipe-stage-title">NLP + Text Normalization</div>
            <div className="pipe-stage-desc">SpaCy tokenization, stop-word removal, unit & spec extraction</div>
          </div>

          <div className="pipe-arrow">↓</div>

          {/* PART 3 */}
          <div className="pipe-stage pipe-stage--exact">
            <div className="pipe-stage-num">PART 3</div>
            <div className="pipe-stage-title">L1 Exact Match</div>
            <div className="pipe-stage-desc">Deterministic exact-code matching before fuzzy stages</div>
          </div>

          <div className="pipe-arrow pipe-arrow--label">↓ Fuzzy Candidate Generation (RapidFuzz)</div>

          {/* PART 4 — Hybrid Engine */}
          <div className="pipe-hybrid-block">
            <div className="pipe-hybrid-header">
              <div className="pipe-stage-num">PART 4</div>
              <div className="pipe-hybrid-title">4-Layer Hybrid AI Engine</div>
            </div>
            <div className="pipe-hybrid-layers">
              <div className="pipe-layer">
                <div className="pipe-layer-tag">LAYER 1</div>
                <div className="pipe-layer-name">Attribute Matching</div>
                <div className="pipe-layer-detail">Dimension, grade & unit attribute comparison</div>
              </div>
              <div className="pipe-layer">
                <div className="pipe-layer-tag">LAYER 2</div>
                <div className="pipe-layer-name">Semantic Matching</div>
                <div className="pipe-layer-detail">BGE vector embeddings + cosine similarity</div>
              </div>
              <div className="pipe-layer">
                <div className="pipe-layer-tag">LAYER 3</div>
                <div className="pipe-layer-name">Specification Compatibility</div>
                <div className="pipe-layer-detail">Engineering spec cross-check and tolerance analysis</div>
              </div>
              <div className="pipe-layer">
                <div className="pipe-layer-tag">LAYER 4</div>
                <div className="pipe-layer-name">Engineering Rules</div>
                <div className="pipe-layer-detail">Domain-specific conflict detection and override logic</div>
              </div>
            </div>
          </div>

          <div className="pipe-arrow">↓</div>

          {/* PART 5 */}
          <div className="pipe-stage pipe-stage--decision">
            <div className="pipe-stage-num">PART 5</div>
            <div className="pipe-stage-title">Hybrid Decision Engine</div>
            <div className="pipe-stage-desc">Weighted score fusion across all four layers</div>
          </div>

          <div className="pipe-arrow">↓</div>

          {/* PART 6 */}
          <div className="pipe-stage pipe-stage--routing">
            <div className="pipe-stage-num">PART 6</div>
            <div className="pipe-stage-title">Confidence-Based Routing</div>
            <div className="pipe-stage-desc">Auto-approve high-confidence · Flag ambiguous · Escalate conflicts</div>
          </div>

          <div className="pipe-arrow">↓</div>

          {/* PART 7 */}
          <div className="pipe-stage pipe-stage--output">
            <div className="pipe-stage-num">PART 7</div>
            <div className="pipe-stage-title">Output for Harmonization</div>
            <div className="pipe-stage-desc">SAP/ERP-ready harmonized material master export</div>
          </div>
        </div>
      </section>

      {/* Feature Block with Video */}
      <section className="lp-feature-block" id="usecases">
        <div className="lp-feature-content">
          <h3>Move from data mess to trusted context for business initiatives.</h3>
          <ul>
            <li>Transform siloed material codes into comprehensive profiles that fuel real-time decisions.</li>
            <li>Act with governed data and business context to streamline digital procurement operations.</li>
            <li>De-risk strategic initiatives and accelerate innovation with a flexible, AI-ready data foundation.</li>
          </ul>
          <a href="#platform" onClick={onLaunch}>Get started with business leaders →</a>
        </div>
        <div className="lp-feature-media">
          <video autoPlay loop muted playsInline>
            <source src="/reltio_animation_light1.mp4" type="video/mp4" />
          </video>
        </div>
      </section>

      {/* Testimonial Strip */}
      <section className="lp-testimonial">
        <h2>
          "MatriX's core capabilities enable new procurement experiences to quickly move from experiment to scale without creating additional dependencies."
        </h2>
        <p>— Executive Director, Supply Chain, BHEL</p>
      </section>

      {/* Bottom CTA */}
      <section className="lp-bottom-cta">
        <h2>Ready to transform your material data?</h2>
        <button className="lp-btn-glass lp-cta-btn" onClick={onLaunch}>REQUEST A DEMO</button>
      </section>

      {/* Footer */}
      <footer className="lp-footer" id="company">
        <div className="lp-footer-grid">
          <div className="lp-footer-brand">
            <div className="lp-nav-logo" style={{ color: 'white', marginBottom: '8px' }}>
              <img src={matriXLogo} alt="MatriX Logo" className="lp-logo-img lp-logo-img--sm" />
              <span className="lp-logo-text" style={{ color: 'white' }}>MatriX</span>
            </div>
            <p>Unified, trusted, and real-time data is mission critical as organizations move beyond analytical AI toward autonomous, agentic AI solutions.</p>
          </div>
          <div className="lp-footer-col">
            <h5>Platform</h5>
            <a href="#platform">Intelligent 360</a>
            <a href="#platform">Multidomain MDM</a>
            <a href="#platform">AgentFlow</a>
            <a href="#platform">Entity Resolution</a>
          </div>
          <div className="lp-footer-col" id="company-links">
            <h5>Company</h5>
            <a href="#company">Why MatriX</a>
            <a href="#company">Leadership</a>
            <a href="#company">Careers</a>
            <a href="#company">Contact Us</a>
          </div>
          <div className="lp-footer-col" id="resources">
            <h5>Resources</h5>
            <a href="#resources">Documentation</a>
            <a href="#resources">Customer Support</a>
            <a href="#resources">Trust Center</a>
            <a href="#resources">Community</a>
          </div>
        </div>
        <div className="lp-footer-bottom">
          <span>© 2026 MatriX — Material Harmonization Intelligence.</span>
          <span>Privacy Policy | Terms and Conditions | Sitemap</span>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
