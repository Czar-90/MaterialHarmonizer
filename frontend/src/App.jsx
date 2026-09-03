import React, { useState } from 'react';
import UploadForm from './components/UploadForm';
import MaterialsList from './components/MaterialsList';
import MatchResults from './components/MatchResults';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import ValidationDashboard from './components/ValidationDashboard';
import Dashboard from './components/Dashboard';
import { Upload, List, GitMerge, BarChart2, CheckSquare, Github } from 'lucide-react';

const STEPS = [
  { id: 'upload',     label: 'Upload',     icon: Upload },
  { id: 'materials',  label: 'Materials',  icon: List },
  { id: 'matching',   label: 'Matching',   icon: GitMerge },
  { id: 'analytics',  label: 'Analytics',  icon: BarChart2 },
  { id: 'validation', label: 'Validation', icon: CheckSquare },
];

export default function App() {
  const [showDashboard, setShowDashboard] = useState(true);
  const [currentStep, setCurrentStep] = useState('upload');
  const [materials, setMaterials]     = useState([]);
  const [matches, setMatches]         = useState([]);

  const handleUploadSuccess = (uploadedMaterials, foundMatches) => {
    setMaterials(uploadedMaterials);
    setMatches(foundMatches || []);
    setCurrentStep('matching');
  };

  const handleMatchesFound = (foundMatches) => {
    setMatches(foundMatches);
    setCurrentStep('matching');
  };

  if (showDashboard) {
    return <Dashboard onLaunch={() => setShowDashboard(false)} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 flex flex-col">

      {/* ─── Header ──────────────────────────────────────────────── */}
      <header className="bg-gradient-to-r from-navy-900 to-blue-900 text-white shadow-2xl sticky top-0 z-40"
              style={{ background: 'linear-gradient(135deg, #0a1628 0%, #0f2044 50%, #1e3a8a 100%)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            {/* Logo mark */}
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-yellow-400 to-orange-500 flex items-center justify-center font-black text-white text-lg shadow-lg">
              MH
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                Material<span className="text-yellow-400">Harmonizer</span>
              </h1>
              <p className="text-blue-300 text-xs sm:text-sm font-medium">
                One Nation, One Material Code · SIH 2026 PS26099
              </p>
            </div>
          </div>
          <a
            href="https://github.com/Xploit-Ghost/MaterialHarmonizer"
            target="_blank"
            rel="noreferrer"
            className="hidden sm:flex items-center gap-2 text-blue-200 hover:text-white text-sm font-medium transition-colors"
          >
            <Github className="w-4 h-4" />
            GitHub
          </a>
        </div>

        {/* ─── Step Nav ────────────────────────────────────────── */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-3">
          <nav className="flex gap-1 overflow-x-auto">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isActive = currentStep === step.id;
              const isPast = STEPS.findIndex(s => s.id === currentStep) > idx;
              return (
                <button
                  key={step.id}
                  onClick={() => setCurrentStep(step.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
                    isActive
                      ? 'bg-yellow-400 text-gray-900 shadow-md'
                      : isPast
                      ? 'text-blue-200 hover:text-white hover:bg-white/10'
                      : 'text-blue-400 hover:text-blue-200 hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {step.label}
                  {isPast && <span className="ml-0.5 text-green-400">✓</span>}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* ─── Main Content ─────────────────────────────────────────── */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 animate-fade-in">

        {currentStep === 'upload' && (
          <UploadForm onSuccess={handleUploadSuccess} />
        )}

        {currentStep === 'materials' && (
          <MaterialsList
            materials={materials}
            onRunMatching={handleMatchesFound}
          />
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
          <ValidationDashboard
            matches={matches}
            onUpdate={(updated) => setMatches(updated)}
          />
        )}
      </main>

      {/* ─── Footer ──────────────────────────────────────────────── */}
      <footer className="bg-gray-900 text-gray-400 py-5 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm">
          <span>SIH 2026 · Problem Statement PS26099 · AI-Driven Material Harmonization</span>
          <span className="text-gray-600">Built with React + Node.js + Python</span>
        </div>
      </footer>
    </div>
  );
}
