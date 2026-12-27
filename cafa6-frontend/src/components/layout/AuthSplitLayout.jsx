import { Dna } from 'lucide-react';

const HELIX_RINGS = [
  { top: '24%', right: '-4%', width: 220, height: 62, rotate: '12deg', opacity: 0.14 },
  { top: '34%', right: '-3%', width: 230, height: 64, rotate: '10deg', opacity: 0.12 },
  { top: '44%', right: '-4%', width: 240, height: 66, rotate: '11deg', opacity: 0.11 },
  { top: '54%', right: '-3%', width: 230, height: 64, rotate: '9deg', opacity: 0.1 },
  { top: '64%', right: '-4%', width: 220, height: 62, rotate: '12deg', opacity: 0.09 },
  { top: '74%', right: '-3%', width: 210, height: 60, rotate: '10deg', opacity: 0.08 },
];

const AuthSplitLayout = ({ children, embedded = false }) => {
  return (
    <div
      className={
        embedded
          ? 'rounded-[24px] overflow-hidden border border-[#E1E9EA] shadow-[0_10px_30px_rgba(11,37,51,0.06)] bg-white grid lg:grid-cols-2 min-h-[640px]'
          : 'min-h-screen bg-white grid lg:grid-cols-2'
      }
    >
      {/* Left dark gradient brand panel */}
      <div className="helix-hero-gradient relative overflow-hidden text-white flex flex-col justify-between px-8 py-10 sm:px-12 lg:px-14 lg:py-12 min-h-[340px] lg:min-h-full">
        {/* Decorative background rings */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-48 left-[-10%] w-[520px] h-[520px] rounded-full border border-white/[0.06]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-[4%] w-[420px] h-[420px] rounded-full border border-white/[0.05]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[-18%] right-[-14%] w-[440px] h-[440px] rounded-full border border-[#5EEAD4]/[0.07]"
        />
        {HELIX_RINGS.map((ring, idx) => (
          <div
            key={idx}
            aria-hidden="true"
            className="pointer-events-none absolute rounded-full border border-white hidden sm:block"
            style={{
              top: ring.top,
              right: ring.right,
              width: `${ring.width}px`,
              height: `${ring.height}px`,
              transform: `rotate(${ring.rotate})`,
              opacity: ring.opacity,
            }}
          />
        ))}

        {/* Top Brand */}
        <div className="relative z-10 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2DD4BF] to-[#0E8B7C] flex items-center justify-center shadow-[0_6px_16px_rgba(45,212,191,0.28)] shrink-0">
            <Dna className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-[19px] font-bold tracking-tight text-white leading-none">
              HelixScope
            </div>
            <div className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#8FA7B3] mt-1.5">
              CAFA-6 PREDICTOR
            </div>
          </div>
        </div>

        {/* Center Hero Copy & Facts */}
        <div className="relative z-10 my-10 lg:my-auto max-w-lg">
          <p className="helix-eyebrow-dark mb-4">AI-ASSISTED FUNCTIONAL ANNOTATION</p>
          <h1 className="font-serif text-[36px] sm:text-[46px] lg:text-[52px] font-medium text-white leading-[1.06] tracking-tight">
            Turn protein sequences into research-ready insight.
          </h1>
          <p className="text-[#B7CDD4] text-sm sm:text-[15px] leading-relaxed mt-5 max-w-md">
            Validate FASTA data, explore Gene Ontology predictions, compare model performance, and
            preserve a reproducible history in one focused workspace.
          </p>

          <div className="grid grid-cols-3 gap-6 sm:gap-8 mt-10 pt-2">
            <div>
              <div className="text-xl sm:text-2xl font-bold text-white tracking-tight">3</div>
              <div className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#8FA7B3] mt-1">
                GO ontologies
              </div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold text-white tracking-tight">IUPAC</div>
              <div className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#8FA7B3] mt-1">
                validated input
              </div>
            </div>
            <div>
              <div className="text-xl sm:text-2xl font-bold text-white tracking-tight">JWT</div>
              <div className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#8FA7B3] mt-1">
                secured access
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 text-xs text-[#7D9BA6]">
          Final Year Project &middot; COMSATS University Islamabad, Vehari Campus
        </div>
      </div>

      {/* Right white form panel */}
      <div className="bg-white flex items-center justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="w-full max-w-[430px]">{children}</div>
      </div>
    </div>
  );
};

export default AuthSplitLayout;
