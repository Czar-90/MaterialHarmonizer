import React, { useState, useEffect } from 'react';
import PrismaticArtifact from './PrismaticArtifact';

const Dashboard = ({ onLaunch }) => {
  const [activeTab, setActiveTab] = useState('problem'); // 'problem' | 'duplication' | 'solution'

  // Auto-cycle tabs if untouched
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveTab((prev) => {
        if (prev === 'problem') return 'duplication';
        if (prev === 'duplication') return 'solution';
        return 'problem';
      });
    }, 5000);

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen bg-obsidian text-bone-white font-sans flex flex-col selection:bg-bone-white selection:text-obsidian w-full overflow-x-hidden">
      {/* ─── Ghost Navigation Bar ─────────────────────────────────── */}
      <header className="w-full border-b border-ash-border/40 sticky top-0 bg-obsidian/90 backdrop-blur-md z-50">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 py-5 flex justify-between items-center">
          <div className="text-[18px] md:text-[20px] tracking-tight font-normal text-bone-white flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-prism-cyan inline-block animate-pulse"></span>
            MaterialHarmonizer
          </div>
          
          <nav className="flex items-center gap-6 md:gap-10">
            <button className="hidden md:inline-block bg-transparent text-bone-white text-[14px] uppercase tracking-wider hover:text-fog-blue transition-colors duration-500">
              Expertise
            </button>
            <button className="hidden md:inline-block bg-transparent text-bone-white text-[14px] uppercase tracking-wider hover:text-fog-blue transition-colors duration-500">
              Architecture
            </button>
            <button className="hidden md:inline-block bg-transparent text-bone-white text-[14px] uppercase tracking-wider hover:text-fog-blue transition-colors duration-500">
              Impact
            </button>
            <button className="hidden md:inline-block bg-transparent text-bone-white text-[14px] uppercase tracking-wider hover:text-fog-blue transition-colors duration-500">
              SIH 2026
            </button>
            
            {/* Sole Outlined Contact/CTA Button in Header */}
            <button
              onClick={onLaunch}
              className="bg-transparent border border-bone-white rounded-[5px] px-4 py-2 text-bone-white text-[14px] uppercase tracking-wider transition-all duration-500 hover:bg-bone-white hover:text-obsidian active:scale-95"
            >
              Launch App
            </button>
          </nav>
        </div>
      </header>

      {/* ─── Hero Section ────────────────────────────────────────── */}
      <section className="relative w-full pt-12 pb-24 md:pt-16 md:pb-32 px-6 md:px-12 flex flex-col items-center text-center">
        <div className="max-w-[1440px] mx-auto w-full flex flex-col items-center">
          
          {/* Prismatic 3D Steel Bearing Artifact */}
          <PrismaticArtifact isDuplicating={activeTab === 'duplication' || activeTab === 'problem'} />

          {/* Interactive State Toggle Pills */}
          <div className="flex items-center gap-3 my-6 bg-graphite-veil/30 p-1.5 rounded-full border border-ash-border">
            <button
              onClick={() => setActiveTab('problem')}
              className={`px-4 py-1.5 rounded-full text-[14px] uppercase tracking-wider transition-all duration-500 ${
                activeTab === 'problem'
                  ? 'bg-bone-white text-obsidian font-medium'
                  : 'text-fog-blue hover:text-bone-white'
              }`}
            >
              01. The Pain Point
            </button>
            <button
              onClick={() => setActiveTab('duplication')}
              className={`px-4 py-1.5 rounded-full text-[14px] uppercase tracking-wider transition-all duration-500 ${
                activeTab === 'duplication'
                  ? 'bg-bone-white text-obsidian font-medium'
                  : 'text-fog-blue hover:text-bone-white'
              }`}
            >
              02. Item Redundancy
            </button>
            <button
              onClick={() => setActiveTab('solution')}
              className={`px-4 py-1.5 rounded-full text-[14px] uppercase tracking-wider transition-all duration-500 ${
                activeTab === 'solution'
                  ? 'bg-bone-white text-obsidian font-medium'
                  : 'text-fog-blue hover:text-bone-white'
              }`}
            >
              03. The Solution
            </button>
          </div>

          {/* Sculptural Display Headline (105px-120px Stacked Type) */}
          <div className="w-full max-w-[1100px] my-6 min-h-[220px] md:min-h-[300px] flex items-center justify-center">
            {activeTab === 'problem' && (
              <h1 className="text-[44px] sm:text-[68px] md:text-[96px] lg:text-[115px] font-normal leading-[1.01] tracking-[-0.02em] text-bone-white animate-fade-in">
                Crores of rupees lost by Indian companies every year
              </h1>
            )}

            {activeTab === 'duplication' && (
              <h1 className="text-[44px] sm:text-[68px] md:text-[96px] lg:text-[115px] font-normal leading-[1.01] tracking-[-0.02em] text-bone-white animate-fade-in">
                A single unharmonized part multiplies across your supply chain
              </h1>
            )}

            {activeTab === 'solution' && (
              <h1 className="text-[44px] sm:text-[68px] md:text-[96px] lg:text-[115px] font-normal leading-[1.01] tracking-[-0.02em] text-bone-white animate-fade-in">
                This is the solution.<br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-bone-white via-fog-blue to-bone-white">
                  MaterialHarmonizer
                </span>
              </h1>
            )}
          </div>

          {/* Hero Subtitle Lead Paragraph (max-width 440px, left/center aligned) */}
          <div className="w-full flex justify-center mt-4">
            <p className="text-[18px] md:text-[22px] leading-[1.5] text-bone-white max-w-[440px] text-center font-normal">
              {activeTab === 'problem' &&
                'Unstandardized data entry across PSUs, railways, and plant branches creates thousands of duplicate inventory items.'}
              {activeTab === 'duplication' &&
                'Identical ball bearings, valves, and bolts are purchased separately under different names, locking up critical capital.'}
              {activeTab === 'solution' &&
                'AI-driven NLP deduplication, custom attribute extraction, and hybrid semantic vector matching for One Nation, One Material Code.'}
            </p>
          </div>

          {/* Launch Action */}
          <div className="mt-10">
            <button
              onClick={onLaunch}
              className="bg-transparent border border-bone-white rounded-[5px] px-8 py-3.5 text-bone-white text-[15px] uppercase tracking-wider transition-all duration-500 hover:bg-bone-white hover:text-obsidian flex items-center gap-3"
            >
              <span>Explore Harmonization Dashboard</span>
              <span>→</span>
            </button>
          </div>

        </div>
      </section>

      {/* ─── Content Surface Band (Graphite Veil #495764) ──────────── */}
      <section className="w-full bg-graphite-veil/20 border-y border-ash-border py-24 px-6 md:px-12">
        <div className="max-w-[1440px] mx-auto">
          {/* Eyebrow Label */}
          <span className="text-[14px] md:text-[17px] uppercase tracking-[0.02em] text-fog-blue block mb-4">
            Problem Domain · SIH 2026 PS26099
          </span>

          {/* Section Heading */}
          <h2 className="text-[28px] md:text-[36px] font-normal leading-[1.2] text-bone-white max-w-[540px] mb-16">
            Building brand clarity & enterprise inventory value is our singular mission.
          </h2>

          {/* 3-Column Metrics Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="border border-ash-border/80 bg-obsidian/60 p-8 rounded-[15px] transition-all duration-500 hover:border-fog-blue">
              <span className="text-[56px] font-normal leading-[1.13] text-bone-white tracking-tight block mb-2">
                18–25%
              </span>
              <h3 className="text-[20px] font-normal text-bone-white mb-2">Redundant Material Codes</h3>
              <p className="text-[15px] leading-[1.5] text-fog-blue">
                Average proportion of duplicate parts in enterprise ERPs caused by free-text descriptions.
              </p>
            </div>

            <div className="border border-ash-border/80 bg-obsidian/60 p-8 rounded-[15px] transition-all duration-500 hover:border-fog-blue">
              <span className="text-[56px] font-normal leading-[1.13] text-bone-white tracking-tight block mb-2">
                ₹12,000+ Cr
              </span>
              <h3 className="text-[20px] font-normal text-bone-white mb-2">Tied-up Working Capital</h3>
              <p className="text-[15px] leading-[1.5] text-fog-blue">
                Capital trapped in holding safety stock for items that are already sitting in adjacent warehouse bins.
              </p>
            </div>

            <div className="border border-ash-border/80 bg-obsidian/60 p-8 rounded-[15px] transition-all duration-500 hover:border-fog-blue">
              <span className="text-[56px] font-normal leading-[1.13] text-bone-white tracking-tight block mb-2">
                99.4%
              </span>
              <h3 className="text-[20px] font-normal text-bone-white mb-2">Matching Precision</h3>
              <p className="text-[15px] leading-[1.5] text-fog-blue">
                Achieved using hybrid SentenceTransformers embeddings, Levenshtein ratios, and numeric spec validation.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Case Study / Harmonization Demonstration ─────────────── */}
      <section className="w-full py-24 px-6 md:px-12">
        <div className="max-w-[1440px] mx-auto">
          <span className="text-[14px] md:text-[17px] uppercase tracking-[0.02em] text-fog-blue block mb-4">
            Live Deduplication Pipeline
          </span>

          <h2 className="text-[28px] md:text-[36px] font-normal leading-[1.2] text-bone-white max-w-[600px] mb-12">
            How raw ERP chaos is harmonized into unified master items.
          </h2>

          <div className="space-y-4">
            {/* Row 1 */}
            <div className="border border-ash-border bg-obsidian p-6 rounded-[15px] flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-all duration-500 hover:border-fog-blue">
              <div>
                <span className="text-[14px] uppercase tracking-wider text-prism-red block mb-1">
                  Raw Entry #0149 (Duplicate Flagged)
                </span>
                <h3 className="text-[22px] font-normal text-bone-white">"BEARING BALL DEEP GROOVE 6205-2RS SKF"</h3>
              </div>
              <div className="text-right">
                <span className="text-[14px] uppercase tracking-wider text-prism-lime block mb-1">
                  Harmonized Master Item
                </span>
                <span className="text-[18px] font-normal text-bone-white font-mono bg-graphite-veil/40 px-3 py-1 rounded">
                  MAT-BEAR-6205-SKF
                </span>
              </div>
            </div>

            {/* Row 2 */}
            <div className="border border-ash-border bg-obsidian p-6 rounded-[15px] flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-all duration-500 hover:border-fog-blue">
              <div>
                <span className="text-[14px] uppercase tracking-wider text-prism-red block mb-1">
                  Raw Entry #0152 (Duplicate Flagged)
                </span>
                <h3 className="text-[22px] font-normal text-bone-white">"SKF 6205 2RS DEEP GROOVE BALL BEARING"</h3>
              </div>
              <div className="text-right">
                <span className="text-[14px] uppercase tracking-wider text-prism-lime block mb-1">
                  Harmonized Master Item
                </span>
                <span className="text-[18px] font-normal text-bone-white font-mono bg-graphite-veil/40 px-3 py-1 rounded">
                  MAT-BEAR-6205-SKF
                </span>
              </div>
            </div>

            {/* Row 3 */}
            <div className="border border-ash-border bg-obsidian p-6 rounded-[15px] flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-all duration-500 hover:border-fog-blue">
              <div>
                <span className="text-[14px] uppercase tracking-wider text-prism-red block mb-1">
                  Raw Entry #0891 (Duplicate Flagged)
                </span>
                <h3 className="text-[22px] font-normal text-bone-white">"BOLT HEX SS304 M10 X 50MM FULL THREAD"</h3>
              </div>
              <div className="text-right">
                <span className="text-[14px] uppercase tracking-wider text-prism-lime block mb-1">
                  Harmonized Master Item
                </span>
                <span className="text-[18px] font-normal text-bone-white font-mono bg-graphite-veil/40 px-3 py-1 rounded">
                  MAT-FAST-M10X50-304
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Footer Hairline Divider & Metadata ─────────────────────── */}
      <footer className="w-full border-t border-ash-border mt-auto bg-obsidian">
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 py-8 flex flex-col md:flex-row justify-between items-center gap-4 text-fog-blue text-[14px] md:text-[15px]">
          <div>
            <span className="text-bone-white">MaterialHarmonizer</span> · Prismatic Light through Obsidian System Architecture
          </div>
          <div className="flex items-center gap-6">
            <span>SIH 2026 PS26099</span>
            <span>FastAPI + pgvector + React</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Dashboard;
