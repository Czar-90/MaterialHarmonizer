import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from 'react-query';
import { Toaster } from 'react-hot-toast';
import HeroLanding from './components/HeroLanding';
import UploadForm from './components/UploadForm';
import MaterialsList from './components/MaterialsList';
import MatchResults from './components/MatchResults';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import ValidationDashboard from './components/ValidationDashboard';
import {
  Upload, List, GitMerge, BarChart2, CheckSquare,
  Github, LayoutDashboard, ArrowLeft
} from 'lucide-react';

const queryClient = new QueryClient();

const STEPS = [
  { id: 'upload',     label: 'Upload',     icon: Upload },
  { id: 'materials',  label: 'Materials',  icon: List },
  { id: 'matching',   label: 'Matching',   icon: GitMerge },
  { id: 'analytics',  label: 'Analytics',  icon: BarChart2 },
  { id: 'validation', label: 'Validation', icon: CheckSquare },
];

function AppShell() {
  const [view, setView]           = useState('hero');   // 'hero' | 'app'
  const [currentStep, setStep]    = useState('upload');
  const [materials, setMaterials] = useState([]);
  const [matches, setMatches]     = useState([]);

  const handleUploadSuccess = (uploadedMaterials, foundMatches) => {
    setMaterials(uploadedMaterials);
    setMatches(foundMatches || []);
    setStep('matching');
  };

  const handleMatchesFound = (foundMatches) => {
    setMatches(foundMatches);
    setStep('matching');
  };

  /* ── Hero view ── */
  if (view === 'hero') {
    return (
      <>
        {/* Thin top bar on hero */}
        <div
          className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 py-4"
          style={{ background: 'rgba(8,8,10,0.72)', backdropFilter: 'blur(12px)', borderBottom: '1px solid var(--color-graphite)' }}
        >
          <div className="flex items-center gap-3">
            <BearingLogo />
            <div>
              <span
                className="text-paper-white font-medium"
                style={{ fontSize: 16, letterSpacing: '-0.01em' }}
              >
                Material<span className="text-copper">Harmonizer</span>
              </span>
              <p className="text-ash" style={{ fontSize: 11, letterSpacing: '0.04em' }}>SIH 2026 · PS26099</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="https://github.com/Xploit-Ghost/MaterialHarmonizer"
              target="_blank"
              rel="noreferrer"
              className="nav-ghost flex items-center gap-1.5"
            >
              <Github className="w-3.5 h-3.5" />
              GitHub
            </a>
            <button
              id="launch-platform-nav"
              onClick={() => setView('app')}
              className="btn-secondary"
              style={{ fontSize: 13, padding: '7px 16px' }}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Platform
            </button>
          </div>
        </div>

        <HeroLanding onEnterApp={() => setView('app')} />

        {/* Footer */}
        <footer
          className="px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2"
          style={{ borderTop: '1px solid var(--color-graphite)' }}
        >
          <span className="text-ash" style={{ fontSize: 12, letterSpacing: '0.04em' }}>
            SIH 2026 · Problem Statement PS26099 · AI-Driven Material Harmonization
          </span>
          <span className="text-graphite" style={{ fontSize: 12 }}>
            Built with React + FastAPI + Python + pgvector
          </span>
        </footer>
      </>
    );
  }

  /* ── App view ── */
  const currentIdx = STEPS.findIndex(s => s.id === currentStep);

  return (
    <div className="min-h-screen bg-obsidian flex flex-col">

      {/* ── Sticky App Header ── */}
      <header
        className="sticky top-0 z-40"
        style={{
          background: 'rgba(8,8,10,0.88)',
          backdropFilter: 'blur(16px)',
          borderBottom: '1px solid var(--color-graphite)',
        }}
      >
        <div className="max-w-screen-xl mx-auto px-6 py-3 flex items-center justify-between gap-4">
          {/* Logo + back */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => setView('hero')}
              className="nav-ghost flex items-center gap-1.5"
              title="Back to overview"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Overview</span>
            </button>
            <div className="w-px h-5 bg-graphite" />
            <div className="flex items-center gap-2.5">
              <BearingLogo size={28} />
              <span
                className="text-paper-white font-medium hidden sm:block"
                style={{ fontSize: 15, letterSpacing: '-0.01em' }}
              >
                Material<span className="text-copper">Harmonizer</span>
              </span>
            </div>
          </div>

          {/* Step nav */}
          <nav className="flex items-center gap-1 overflow-x-auto">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isActive = currentStep === step.id;
              const isPast = currentIdx > idx;
              return (
                <button
                  key={step.id}
                  id={`nav-step-${step.id}`}
                  onClick={() => setStep(step.id)}
                  className={[
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-md',
                    'text-xs font-medium whitespace-nowrap',
                    'transition-all duration-200',
                    isActive
                      ? 'bg-paper-white text-obsidian'
                      : isPast
                      ? 'text-fog hover:text-mist hover:bg-slate/30'
                      : 'text-ash hover:text-fog hover:bg-graphite/60',
                  ].join(' ')}
                >
                  <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="hidden sm:inline">{step.label}</span>
                  {isPast && <span className="text-prism-lime ml-0.5 text-xs">✓</span>}
                </button>
              );
            })}
          </nav>

          {/* GitHub */}
          <a
            href="https://github.com/Xploit-Ghost/MaterialHarmonizer"
            target="_blank"
            rel="noreferrer"
            className="nav-ghost hidden md:flex items-center gap-1.5 flex-shrink-0"
          >
            <Github className="w-3.5 h-3.5" />
            GitHub
          </a>
        </div>
      </header>

      {/* ── Main content ── */}
      <main className="flex-1 max-w-screen-xl mx-auto w-full px-6 py-8 animate-fade-in">
        {currentStep === 'upload' && (
          <UploadForm onSuccess={handleUploadSuccess} />
        )}
        {currentStep === 'materials' && (
          <MaterialsList materials={materials} onRunMatching={handleMatchesFound} />
        )}
        {currentStep === 'matching' && (
          <MatchResults
            matches={matches}
            materials={materials}
            onValidationChange={(updated) => setMatches(updated)}
          />
        )}
        {currentStep === 'analytics' && (
          <AnalyticsDashboard materials={materials} matches={matches} />
        )}
        {currentStep === 'validation' && (
          <ValidationDashboard matches={matches} onUpdate={(updated) => setMatches(updated)} />
        )}
      </main>

      {/* ── App Footer ── */}
      <footer
        className="px-6 py-4 flex items-center justify-between"
        style={{ borderTop: '1px solid var(--color-graphite)' }}
      >
        <span className="text-ash" style={{ fontSize: 12 }}>
          SIH 2026 · PS26099 · AI-Driven Material Harmonization
        </span>
        <span className="text-graphite" style={{ fontSize: 12 }}>
          React + FastAPI + pgvector
        </span>
      </footer>
    </div>
  );
}

/* ── Tiny inline bearing logo ── */
function BearingLogo({ size = 32 }) {
  const cx = size / 2;
  const cy = size / 2;
  const R  = size * 0.40;
  const r  = size * 0.22;
  const bR = size * 0.065;
  const track = (R + r) / 2;
  const balls = [0, 1, 2, 3, 4].map(i => {
    const a = (i / 5) * Math.PI * 2;
    return { x: cx + Math.cos(a) * track, y: cy + Math.sin(a) * track };
  });
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <defs>
        <radialGradient id="logoRing" cx="35%" cy="30%" r="70%">
          <stop offset="0%"   stopColor="#464853" />
          <stop offset="100%" stopColor="#1c1d22" />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r={R} fill="url(#logoRing)" />
      <circle cx={cx} cy={cy} r={r} fill="#08080a" />
      {balls.map((b, i) => (
        <circle key={i} cx={b.x} cy={b.y} r={bR}
          fill="#777a88" stroke="#1c1d22" strokeWidth="0.5" />
      ))}
      {/* copper accent ring */}
      <circle cx={cx} cy={cy} r={R}
        fill="none" stroke="rgba(204,145,102,0.35)" strokeWidth="1.2" />
    </svg>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'var(--surface-floating)',
            color: 'var(--color-bone)',
            border: '1px solid var(--color-slate)',
            borderRadius: '10px',
            fontSize: '14px',
          },
          success: { iconTheme: { primary: '#4ade80', secondary: 'var(--surface-floating)' } },
          error:   { iconTheme: { primary: '#f87171', secondary: 'var(--surface-floating)' } },
        }}
      />
      <AppShell />
    </QueryClientProvider>
  );
}
