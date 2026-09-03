import React from 'react';

const PrismaticArtifact = ({ isDuplicating }) => {
  return (
    <div className="relative w-full max-w-[500px] h-[320px] md:h-[380px] flex items-center justify-center mx-auto my-6 select-none">
      {/* Background Chromatic Glow */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-[280px] h-[280px] rounded-full bg-prism-cyan/15 blur-[60px] animate-pulse"></div>
        <div className="w-[240px] h-[240px] rounded-full bg-prism-red/15 blur-[50px] animate-pulse delay-300"></div>
        <div className="w-[220px] h-[220px] rounded-full bg-prism-lime/10 blur-[40px] animate-pulse delay-700"></div>
      </div>

      {/* SVG Filters for Chromatic Aberration & Metallic Shimmer */}
      <svg className="absolute width-0 height-0 overflow-hidden" aria-hidden="true">
        <defs>
          <linearGradient id="chromeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="25%" stopColor="#d1d5db" />
            <stop offset="50%" stopColor="#4b5563" />
            <stop offset="75%" stopColor="#9ca3af" />
            <stop offset="100%" stopColor="#111827" />
          </linearGradient>

          <linearGradient id="innerRaceGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#111827" />
            <stop offset="40%" stopColor="#374151" />
            <stop offset="70%" stopColor="#f3f4f6" />
            <stop offset="100%" stopColor="#1f2937" />
          </linearGradient>

          <radialGradient id="ballShine" cx="35%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="40%" stopColor="#9ca3af" />
            <stop offset="85%" stopColor="#1f2937" />
            <stop offset="100%" stopColor="#000000" />
          </radialGradient>
        </defs>
      </svg>

      {/* Central Main Bearing */}
      <div className={`relative transition-transform duration-1000 cubic-bezier(0.52,0.01,0,1) ${isDuplicating ? 'scale-90' : 'scale-100'}`}>
        {/* RGB Split Aura Rings (Prism Edge Caustics) */}
        <div className="absolute inset-0 rounded-full border-2 border-prism-red/60 transform -translate-x-1.5 -translate-y-1 blur-[1px] opacity-80 mix-blend-screen"></div>
        <div className="absolute inset-0 rounded-full border-2 border-prism-cyan/60 transform translate-x-1.5 translate-y-1 blur-[1px] opacity-80 mix-blend-screen"></div>
        <div className="absolute inset-0 rounded-full border-2 border-prism-lime/50 transform translate-y-1.5 blur-[1px] opacity-70 mix-blend-screen"></div>

        {/* 3D SVG Industrial Ball Bearing */}
        <svg viewBox="0 0 200 200" className="w-[180px] h-[180px] md:w-[220px] md:h-[220px] drop-shadow-[0_20px_50px_rgba(0,0,0,0.9)]">
          {/* Outer Ring Chamfer */}
          <circle cx="100" cy="100" r="96" fill="url(#chromeGrad)" stroke="#403f3f" strokeWidth="2" />
          <circle cx="100" cy="100" r="88" fill="#101010" stroke="#fffdf9" strokeWidth="1" strokeOpacity="0.4" />
          <circle cx="100" cy="100" r="76" fill="url(#innerRaceGrad)" />
          
          {/* Ball Bearings Ring */}
          <g fill="url(#ballShine)">
            <circle cx="100" cy="36" r="14" />
            <circle cx="145" cy="55" r="14" />
            <circle cx="164" cy="100" r="14" />
            <circle cx="145" cy="145" r="14" />
            <circle cx="100" cy="164" r="14" />
            <circle cx="55" cy="145" r="14" />
            <circle cx="36" cy="100" r="14" />
            <circle cx="55" cy="55" r="14" />
          </g>

          {/* Cage Guide Lines */}
          <circle cx="100" cy="100" r="64" fill="none" stroke="#fffdf9" strokeWidth="0.75" strokeOpacity="0.3" strokeDasharray="6 4" />
          
          {/* Inner Ring */}
          <circle cx="100" cy="100" r="52" fill="url(#chromeGrad)" stroke="#403f3f" strokeWidth="1.5" />
          <circle cx="100" cy="100" r="42" fill="#101010" stroke="#fffdf9" strokeWidth="1" strokeOpacity="0.6" />
          
          {/* Center Bore (Void) */}
          <circle cx="100" cy="100" r="32" fill="#101010" />
          <circle cx="100" cy="100" r="32" fill="none" stroke="#403f3f" strokeWidth="2" />
        </svg>
      </div>

      {/* Orbiting Duplicated Bearings (Redundant Parts Multiplied) */}
      <div className={`absolute transition-all duration-1000 ease-out pointer-events-none ${isDuplicating ? 'opacity-80 translate-x-[-140px] translate-y-[-50px] scale-75' : 'opacity-0 translate-x-0 translate-y-0 scale-50'}`}>
        <div className="relative">
          <div className="absolute inset-0 rounded-full border border-prism-red blur-[1px]"></div>
          <svg viewBox="0 0 200 200" className="w-[120px] h-[120px]">
            <circle cx="100" cy="100" r="90" fill="url(#chromeGrad)" opacity="0.8" />
            <circle cx="100" cy="100" r="70" fill="#101010" />
            <circle cx="100" cy="100" r="40" fill="url(#chromeGrad)" />
            <circle cx="100" cy="100" r="25" fill="#101010" />
          </svg>
        </div>
      </div>

      <div className={`absolute transition-all duration-1000 ease-out pointer-events-none ${isDuplicating ? 'opacity-70 translate-x-[140px] translate-y-[-40px] scale-75' : 'opacity-0 translate-x-0 translate-y-0 scale-50'}`}>
        <div className="relative">
          <div className="absolute inset-0 rounded-full border border-prism-cyan blur-[1px]"></div>
          <svg viewBox="0 0 200 200" className="w-[120px] h-[120px]">
            <circle cx="100" cy="100" r="90" fill="url(#chromeGrad)" opacity="0.8" />
            <circle cx="100" cy="100" r="70" fill="#101010" />
            <circle cx="100" cy="100" r="40" fill="url(#chromeGrad)" />
            <circle cx="100" cy="100" r="25" fill="#101010" />
          </svg>
        </div>
      </div>

      <div className={`absolute transition-all duration-1000 ease-out pointer-events-none ${isDuplicating ? 'opacity-60 translate-x-[-30px] translate-y-[110px] scale-65' : 'opacity-0 translate-x-0 translate-y-0 scale-50'}`}>
        <div className="relative">
          <div className="absolute inset-0 rounded-full border border-prism-lime blur-[1px]"></div>
          <svg viewBox="0 0 200 200" className="w-[110px] h-[110px]">
            <circle cx="100" cy="100" r="90" fill="url(#chromeGrad)" opacity="0.7" />
            <circle cx="100" cy="100" r="70" fill="#101010" />
            <circle cx="100" cy="100" r="40" fill="url(#chromeGrad)" />
            <circle cx="100" cy="100" r="25" fill="#101010" />
          </svg>
        </div>
      </div>
    </div>
  );
};

export default PrismaticArtifact;
