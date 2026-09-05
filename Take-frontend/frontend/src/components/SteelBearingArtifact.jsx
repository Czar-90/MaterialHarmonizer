import React, { useRef, useEffect } from 'react';

/**
 * SteelBearingArtifact
 *
 * A 3D-style steel bearing rendered in SVG with:
 * - Obsidian dark fill with graphite surface
 * - RGB-split chromatic aberration edges (prism red / cyan / lime)
 * - A floating + gentle rotation animation via CSS
 * - A ghost "duplicate" sibling that fades in / out to visualise the duplication problem
 */
export default function SteelBearingArtifact({ size = 340 }) {
  const S = size;
  const cx = S / 2;
  const cy = S / 2;
  const R  = S * 0.38;   // outer ring radius
  const r  = S * 0.22;   // inner bore radius
  const ballR = S * 0.055; // ball radius

  // 8 balls evenly spaced
  const ballCount = 8;
  const balls = Array.from({ length: ballCount }, (_, i) => {
    const angle = (i / ballCount) * Math.PI * 2 - Math.PI / 6;
    const track = (R + r) / 2;
    return {
      x: cx + Math.cos(angle) * track,
      y: cy + Math.sin(angle) * track,
    };
  });

  return (
    <div className="relative flex items-center justify-center select-none" style={{ width: S, height: S }}>

      {/* Ghost duplicate — the "evil twin" that fades in to show duplication */}
      <svg
        className="absolute inset-0 animate-ghost-duplicate"
        width={S} height={S}
        viewBox={`0 0 ${S} ${S}`}
        aria-hidden="true"
      >
        <BearingShape cx={cx} cy={cy} R={R} r={r} balls={balls} ballR={ballR} ghost />
      </svg>

      {/* Primary bearing */}
      <svg
        className="animate-float animate-prism-shimmer drop-shadow-2xl"
        width={S} height={S}
        viewBox={`0 0 ${S} ${S}`}
        style={{ filter: 'drop-shadow(0 20px 40px rgba(42,127,255,0.18)) drop-shadow(0 4px 12px rgba(0,0,0,0.8))' }}
        role="img"
        aria-label="Steel bearing — MaterialHarmonizer visual artifact"
      >
        <defs>
          {/* Radial gradient for outer ring */}
          <radialGradient id="ringGrad" cx="35%" cy="30%" r="65%">
            <stop offset="0%"   stopColor="#3a3d46" />
            <stop offset="45%"  stopColor="#1c1d22" />
            <stop offset="100%" stopColor="#08080a" />
          </radialGradient>

          {/* Inner bore gradient */}
          <radialGradient id="boreGrad" cx="40%" cy="35%" r="60%">
            <stop offset="0%"   stopColor="#2e3038" />
            <stop offset="100%" stopColor="#04040a" />
          </radialGradient>

          {/* Ball gradient */}
          <radialGradient id="ballGrad" cx="30%" cy="25%" r="65%">
            <stop offset="0%"   stopColor="#c7c9d1" />
            <stop offset="40%"  stopColor="#777a88" />
            <stop offset="100%" stopColor="#1c1d22" />
          </radialGradient>

          {/* Specular highlight gradient */}
          <radialGradient id="specGrad" cx="30%" cy="25%" r="55%">
            <stop offset="0%"   stopColor="rgba(255,255,255,0.6)" stopOpacity="0.6" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" stopOpacity="0" />
          </radialGradient>

          {/* Chromatic aberration — red channel */}
          <filter id="chromaRed" x="-10%" y="-10%" width="120%" height="120%">
            <feColorMatrix type="matrix"
              values="1 0 0 0 0   0 0 0 0 0   0 0 0 0 0   0 0 0 1 0" />
          </filter>
          {/* Chromatic aberration — cyan channel */}
          <filter id="chromaCyan" x="-10%" y="-10%" width="120%" height="120%">
            <feColorMatrix type="matrix"
              values="0 0 0 0 0   0 1 0 0 0   0 0 1 0 0   0 0 0 1 0" />
          </filter>
          {/* Chromatic aberration — lime channel */}
          <filter id="chromaLime" x="-10%" y="-10%" width="120%" height="120%">
            <feColorMatrix type="matrix"
              values="0 0 0 0 0   0 1 0 0 0   0 0 0 0 0   0 0 0 1 0" />
          </filter>

          {/* Clip to bearing shape */}
          <clipPath id="bearingClip">
            <circle cx={cx} cy={cy} r={R + 6} />
          </clipPath>
        </defs>

        {/* ── Chromatic prism halos (bleed outside the ring) ── */}
        <circle cx={cx - 5} cy={cy - 4} r={R + 4}
          fill="none" stroke="#ff2a2a" strokeWidth="3"
          opacity="0.35" filter="url(#chromaRed)" />
        <circle cx={cx + 5} cy={cy + 4} r={R + 4}
          fill="none" stroke="#2a7fff" strokeWidth="3"
          opacity="0.35" filter="url(#chromaCyan)" />
        <circle cx={cx + 3} cy={cy - 5} r={R + 2}
          fill="none" stroke="#2aff2a" strokeWidth="2"
          opacity="0.2" filter="url(#chromaLime)" />

        {/* ── Outer ring ── */}
        <circle cx={cx} cy={cy} r={R} fill="url(#ringGrad)" />

        {/* Outer ring edge highlight */}
        <circle cx={cx} cy={cy} r={R}
          fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />

        {/* Top-left specular arc */}
        <path
          d={`M ${cx - R * 0.6} ${cy - R * 0.7}
              A ${R} ${R} 0 0 1 ${cx + R * 0.2} ${cy - R * 0.95}`}
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* ── Race track groove ── */}
        <circle cx={cx} cy={cy} r={(R + r) / 2}
          fill="none" stroke="rgba(0,0,0,0.6)" strokeWidth={R - r} />
        <circle cx={cx} cy={cy} r={(R + r) / 2}
          fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth={R - r - 2} />

        {/* ── Balls ── */}
        {balls.map((b, i) => (
          <g key={i}>
            {/* Ball shadow */}
            <circle cx={b.x + 2} cy={b.y + 2} r={ballR + 1}
              fill="rgba(0,0,0,0.5)" />
            {/* Ball body */}
            <circle cx={b.x} cy={b.y} r={ballR}
              fill="url(#ballGrad)" />
            {/* Ball specular */}
            <circle cx={b.x - ballR * 0.3} cy={b.y - ballR * 0.3}
              r={ballR * 0.35}
              fill="url(#specGrad)" opacity="0.9" />
          </g>
        ))}

        {/* ── Inner bore ── */}
        <circle cx={cx} cy={cy} r={r} fill="url(#boreGrad)" />
        {/* Bore rim highlight */}
        <circle cx={cx} cy={cy} r={r}
          fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1.5" />
        {/* Bore inner shadow ring */}
        <circle cx={cx} cy={cy} r={r - 6}
          fill="none" stroke="rgba(0,0,0,0.4)" strokeWidth="6" />

        {/* ── Center mark ── */}
        <circle cx={cx} cy={cy} r={4} fill="rgba(255,255,255,0.1)" />

        {/* ── Whole-ring outer specular ── */}
        <circle cx={cx} cy={cy} r={R + 1}
          fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />

      </svg>
    </div>
  );
}

/* ── Helper: reusable bearing shape for ghost twin ── */
function BearingShape({ cx, cy, R, r, balls, ballR, ghost }) {
  const alpha = ghost ? 0.45 : 1;
  return (
    <g opacity={alpha}>
      <circle cx={cx + 8} cy={cy + 4} r={R}
        fill="none" stroke="#2a7fff" strokeWidth="2" opacity="0.5" />
      <circle cx={cx + 8} cy={cy + 4} r={r}
        fill="rgba(42,127,255,0.05)" stroke="#2a7fff" strokeWidth="1" opacity="0.5" />
      {balls.map((b, i) => (
        <circle key={i} cx={b.x + 8} cy={b.y + 4} r={ballR}
          fill="rgba(42,127,255,0.15)" stroke="#2a7fff" strokeWidth="0.5" opacity="0.6" />
      ))}
    </g>
  );
}
