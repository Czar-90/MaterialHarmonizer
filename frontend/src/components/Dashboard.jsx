import React, { useState, useEffect } from 'react';

const Dashboard = ({ onLaunch }) => {
  const [showSolution, setShowSolution] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSolution(true);
    }, 6650); // Matches the duplication animation cycle

    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-obsidian text-bone-white font-sans flex flex-col relative overflow-hidden w-full">
      {/* Ghost Navigation */}
      <nav className="w-full flex justify-between items-center px-10 py-6 absolute top-0 left-0 z-50">
        <div className="text-[20px] tracking-tight font-normal">MaterialHarmonizer</div>
        <div className="flex items-center gap-8">
          <button className="bg-transparent text-bone-white text-[14px] uppercase tracking-wide hover:text-fog-blue transition-colors duration-500">Expertise</button>
          <button className="bg-transparent text-bone-white text-[14px] uppercase tracking-wide hover:text-fog-blue transition-colors duration-500">Work</button>
          <button className="bg-transparent text-bone-white text-[14px] uppercase tracking-wide hover:text-fog-blue transition-colors duration-500">Team</button>
          <button className="bg-transparent text-bone-white text-[14px] uppercase tracking-wide hover:text-fog-blue transition-colors duration-500">Careers</button>
          <button 
            className="bg-transparent border border-bone-white rounded-md px-[15px] py-[9px] text-bone-white text-[14px] uppercase transition-all duration-500 hover:bg-bone-white hover:text-obsidian" 
            onClick={onLaunch}
          >
            Launch App
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="flex-grow flex flex-col justify-center items-center text-center px-6 relative z-10 w-full mt-24">
        <div className="max-w-[1440px] mx-auto relative w-full flex flex-col items-center justify-center min-h-[70vh]">
          
          {/* Steel Bearing Animation Wrapper */}
          <div className="bearing-container mb-12">
            <div className="steel-bearing"></div>
            <div className="duplicated-bearing dup-1"></div>
            <div className="duplicated-bearing dup-2"></div>
            <div className="duplicated-bearing dup-3"></div>
          </div>

          {/* Typography Block */}
          <div className="relative z-20 pointer-events-none mt-10 w-full h-[300px] flex items-center justify-center">
            <h1 className="text-[60px] md:text-[105px] lg:text-[136px] leading-[1.00] tracking-[-2.72px] font-normal text-bone-white max-w-[1200px] mx-auto mix-blend-difference relative w-full">
              <span className={`transition-opacity duration-1000 w-full block ${showSolution ? 'opacity-0 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2' : 'opacity-100 relative'}`}>
                Crores of rupees lost by Indian companies every year to duplicate inventory
              </span>
              <span className={`transition-opacity duration-1000 w-full block ${showSolution ? 'opacity-100 relative' : 'opacity-0 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'}`}>
                This is the solution.<br />MaterialHarmonizer
              </span>
            </h1>
          </div>
          
          <p className="mt-8 text-[18px] md:text-[22px] leading-[1.2] tracking-[-0.22px] text-bone-white max-w-[440px] text-center font-normal transition-opacity duration-1000">
            {showSolution ? 'Eliminating redundancy across massive supply chains with AI-driven deduplication and semantic analysis.' : 'A single unharmonized part multiplies across your supply chain, tying up critical capital.'}
          </p>

        </div>
      </main>

      {/* Footer Divider */}
      <footer className="w-full border-t border-ash-border mt-auto relative z-50 bg-obsidian">
        <div className="max-w-[1440px] mx-auto px-10 py-6 flex justify-between text-fog-blue text-[15px]">
          <span>© 2026 MaterialHarmonizer</span>
          <span>SIH 2026 Submission</span>
        </div>
      </footer>
    </div>
  );
};

export default Dashboard;
