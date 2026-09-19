import React, { useEffect, useRef, useState } from 'react';
import matriXLogo from '../assets/matrix_logo.jpg';
import { ArrowRight, IndianRupee, AlertTriangle, Layers, Cpu } from 'lucide-react';

/* ─── Animated counter hook ─── */
function useCountUp(target, duration = 2400, start = false) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!start) return;
    let startTime = null;
    const step = (timestamp) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      setValue(Math.floor(eased * target));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [target, duration, start]);
  return value;
}

/* ─── Hero text phases ─── */
const HERO_PHASES = [
  {
    id: 'problem',
    eyebrow: 'THE PROBLEM',
    headingLines: ['₹3,000 Crore', 'lost every year'],
    subLines: ['by Indian PSUs & CPSEs', 'in duplicate material inventory.'],
    accent: 'text-copper-gradient',
  },
  {
    id: 'duplicate',
    eyebrow: 'SAME PART. DIFFERENT CODES.',
    headingLines: ['One bearing.', 'Entered 47 times.'],
    subLines: ['Across HPCL, BHEL, NTPC & more —', 'the same bolt. The same bearing. Infinite codes.'],
    accent: 'text-prism-cyan',
  },
  {
    id: 'solution',
    eyebrow: 'THE SOLUTION',
    headingLines: ['Matri', 'X.'],
    subLines: ['AI that reads, matches & merges', 'every duplicate. Automatically.'],
    accent: 'text-paper-white',
  },
];

/* ─── Stat tiles ─── */
const STATS = [
  { icon: IndianRupee, label: 'Crore saved annually',    target: 3000,  suffix: 'Cr+', prefix: '₹' },
  { icon: Layers,      label: 'Duplicate entries caught', target: 2.4,   suffix: 'M',  prefix: '',  isDecimal: true },
  { icon: AlertTriangle,label: 'CPSEs affected',         target: 89,    suffix: '',   prefix: '' },
  { icon: Cpu,         label: 'Matching accuracy',        target: 97,    suffix: '%',  prefix: '' },
];

export default function HeroLanding({ onEnterApp }) {
  const [phase, setPhase] = useState(0);
  const [statsVisible, setStatsVisible] = useState(false);
  const [textKey, setTextKey] = useState(0);
  const statsRef = useRef(null);

  /* Cycle hero text every 4 seconds */
  useEffect(() => {
    const id = setInterval(() => {
      setPhase(p => (p + 1) % HERO_PHASES.length);
      setTextKey(k => k + 1);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  /* Trigger stat counters when scrolled into view */
  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setStatsVisible(true); obs.disconnect(); }
    }, { threshold: 0.3 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const current = HERO_PHASES[phase];

  return (
    <div className="min-h-screen bg-obsidian noise-overlay relative overflow-hidden">

      {/* ── Ambient glow behind artifact ── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse 60% 50% at 60% 45%, rgba(42,127,255,0.07) 0%, transparent 70%)',
        }}
      />

      {/* ═══ HERO SECTION ═══ */}
      <section
        className="relative flex flex-col lg:flex-row items-center justify-between gap-12 px-8 lg:px-16 xl:px-24"
        style={{ minHeight: '100vh', paddingTop: '100px', paddingBottom: '60px' }}
      >

        {/* ── Left: Text ── */}
        <div className="flex-1 flex flex-col gap-6 z-10" style={{ maxWidth: 560 }}>

          {/* Eyebrow */}
          <div
            key={`ey-${textKey}`}
            className="animate-fade-in"
          >
            <span
              className="inline-flex items-center gap-2 badge badge-copper"
              style={{ fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase' }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-copper animate-pulse-ring"
                style={{ flexShrink: 0 }}
              />
              {current.eyebrow}
            </span>
          </div>

          {/* Headline */}
          <div key={`h-${textKey}`} className="animate-slide-up">
            <h1
              className="text-paper-white font-medium leading-none"
              style={{ fontSize: 'clamp(48px, 6vw, 88px)', letterSpacing: '0.01em', lineHeight: 1.04 }}
            >
              {current.headingLines.map((line, i) => (
                <span
                  key={i}
                  className={`block ${i === 0 && current.id === 'problem' ? 'text-copper-gradient' : ''}`}
                  style={{
                    animationDelay: `${i * 0.1}s`,
                    color: i === 0 && current.id === 'duplicate' ? 'var(--color-prism-cyan)' : undefined,
                  }}
                >
                  {line}
                </span>
              ))}
            </h1>
          </div>

          {/* Subtext */}
          <div key={`s-${textKey}`} className="animate-fade-in" style={{ animationDelay: '0.2s' }}>
            {current.subLines.map((line, i) => (
              <p
                key={i}
                className="text-fog"
                style={{ fontSize: 18, lineHeight: 1.55 }}
              >
                {line}
              </p>
            ))}
          </div>

          {/* CTA */}
          <div className="flex flex-wrap gap-3 pt-2" style={{ animationDelay: '0.3s' }}>
            <button
              id="enter-app-btn"
              onClick={onEnterApp}
              className="btn-primary"
              style={{ fontSize: 15, padding: '12px 28px' }}
            >
              Launch Platform
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="https://github.com/Xploit-Ghost/MaterialHarmonizer"
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
              style={{ fontSize: 15, padding: '12px 24px' }}
            >
              GitHub
            </a>
          </div>

          {/* SIH badge */}
          <p
            className="text-ash"
            style={{ fontSize: 12, letterSpacing: '0.06em', textTransform: 'uppercase', paddingTop: 8 }}
          >
            Smart India Hackathon 2026 · PS26099 · One Nation One Material Code
          </p>
        </div>

        {/* ── Right: MatriX Logo ── */}
        <div className="flex-shrink-0 z-10 flex items-center justify-center lg:justify-end w-full lg:w-auto">
          <img
            src={matriXLogo}
            alt="MatriX"
            style={{
              width: 320,
              height: 320,
              objectFit: 'contain',
              borderRadius: 24,
              filter: 'drop-shadow(0 0 60px rgba(0,196,204,0.25)) drop-shadow(0 0 120px rgba(0,71,171,0.2))',
              animation: 'float 6s ease-in-out infinite',
            }}
          />
        </div>

      </section>

      {/* ═══ STATS BAND ═══ */}
      <section
        ref={statsRef}
        className="relative px-8 lg:px-16 xl:px-24 py-20"
        style={{ borderTop: '1px solid var(--color-graphite)' }}
      >
        {/* Section eyebrow */}
        <p
          className="text-ash text-center mb-12"
          style={{ fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase' }}
        >
          The Scale of the Problem
        </p>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto">
          {STATS.map((s, i) => (
            <StatTile key={s.label} {...s} visible={statsVisible} delay={i * 120} />
          ))}
        </div>
      </section>

      {/* ═══ HOW IT WORKS ═══ */}
      <section
        className="relative px-8 lg:px-16 xl:px-24 py-20"
        style={{ borderTop: '1px solid var(--color-graphite)' }}
      >
        <div className="max-w-5xl mx-auto">
          <p
            className="text-ash mb-3"
            style={{ fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase' }}
          >
            Pipeline
          </p>
          <h2
            className="text-paper-white font-medium mb-12"
            style={{ fontSize: 'clamp(28px, 3.5vw, 44px)', lineHeight: 1.2 }}
          >
            Four layers of intelligence.<br />
            <span className="text-fog font-normal">One unified material code.</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {PIPELINE_STEPS.map((step, i) => (
              <PipelineCard key={step.title} step={step} index={i} />
            ))}
          </div>
        </div>
      </section>

      {/* ═══ BOTTOM CTA ═══ */}
      <section
        className="relative px-8 lg:px-16 xl:px-24 py-24 text-center"
        style={{ borderTop: '1px solid var(--color-graphite)' }}
      >
        <p
          className="text-ash mb-4"
          style={{ fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase' }}
        >
          Ready to harmonize?
        </p>
        <h2
          className="text-paper-white font-medium mb-8"
          style={{ fontSize: 'clamp(32px, 4vw, 56px)', lineHeight: 1.1 }}
        >
          Upload your CSV.<br />
          <span className="text-copper-gradient">We do the rest.</span>
        </h2>
        <button
          onClick={onEnterApp}
          className="btn-primary"
          style={{ fontSize: 16, padding: '14px 36px' }}
        >
          Get Started
          <ArrowRight className="w-5 h-5" />
        </button>
      </section>

    </div>
  );
}

/* ── Stat tile ── */
function StatTile({ icon: Icon, label, target, suffix, prefix, isDecimal, visible, delay }) {
  const intTarget = isDecimal ? Math.floor(target * 10) : target;
  const raw = useCountUp(intTarget, 2000, visible);
  const displayed = isDecimal ? (raw / 10).toFixed(1) : raw.toLocaleString('en-IN');

  return (
    <div
      className="stat-card flex flex-col gap-3"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center"
        style={{ background: 'var(--surface-floating)', border: '1px solid var(--color-slate)' }}
      >
        <Icon className="w-4 h-4 text-copper" />
      </div>
      <p
        className="text-paper-white font-semibold"
        style={{ fontSize: 'clamp(24px, 2.5vw, 36px)', lineHeight: 1 }}
      >
        {prefix}{displayed}{suffix}
      </p>
      <p className="text-ash" style={{ fontSize: 13 }}>{label}</p>
    </div>
  );
}

/* ── Pipeline step card ── */
const PIPELINE_STEPS = [
  {
    number: '01',
    title:  'Normalize',
    desc:   'Strips noise, resolves abbreviations, standardizes units across all CPSE datasets.',
    color:  'var(--color-prism-cyan)',
  },
  {
    number: '02',
    title:  'Extract',
    desc:   'Regex parses specs — thread, grade, dimensions — into structured attributes.',
    color:  'var(--color-prism-lime)',
  },
  {
    number: '03',
    title:  'Match',
    desc:   'Hybrid engine: vector embeddings + fuzzy ratios + hard spec comparison with category guards.',
    color:  'var(--color-copper)',
  },
  {
    number: '04',
    title:  'Validate',
    desc:   'Scores route to auto-merge (≥90%) or human-in-the-loop review (75–89%).',
    color:  'var(--color-prism-red)',
  },
];

function PipelineCard({ step, index }) {
  return (
    <div
      className="card-floating relative overflow-hidden"
      style={{ animationDelay: `${index * 80}ms` }}
    >
      {/* Number watermark */}
      <span
        aria-hidden="true"
        className="absolute top-4 right-4 font-bold"
        style={{ fontSize: 40, color: 'var(--color-graphite)', lineHeight: 1 }}
      >
        {step.number}
      </span>

      {/* Accent bar */}
      <div
        className="w-8 h-1 rounded-full mb-4"
        style={{ background: step.color }}
      />

      <h3
        className="text-paper-white font-medium mb-2"
        style={{ fontSize: 20 }}
      >
        {step.title}
      </h3>
      <p className="text-ash" style={{ fontSize: 14, lineHeight: 1.6 }}>
        {step.desc}
      </p>
    </div>
  );
}
