import type { ParsedIranianPlate } from '../types/anpr';

interface IranianPlateProps {
  parsed: ParsedIranianPlate;
  size?: 'hero' | 'card' | 'compact';
  className?: string;
}

const SIZE_CONFIG = {
  hero: {
    outer: 'h-[82px] sm:h-[92px] w-full max-w-[396px] rounded-[7px] border-[2px]',
    band: 'w-[42px] sm:w-[46px] px-1 py-1.5',
    flag: 'w-[22px] h-[13px]',
    irText: 'text-[7px] sm:text-[7.5px] leading-[1.05] tracking-[0.06em]',
    digits: 'text-[34px] sm:text-[39px] tracking-[0.03em]',
    letter: 'text-[31px] sm:text-[36px] mx-2 sm:mx-2.5 -mt-0.5',
    rightBox: 'w-[70px] sm:w-[78px] border-l-[2px]',
    iranLabel: 'text-[11px] sm:text-[12px] pt-1',
    provinceCode: 'text-[27px] sm:text-[31px] pb-1',
    screw: 'w-[5px] h-[5px]',
  },
  card: {
    outer: 'h-[50px] w-[224px] rounded-[5px] border-[1.5px]',
    band: 'w-[25px] px-0.5 py-1',
    flag: 'w-[14px] h-[8.5px]',
    irText: 'text-[4.8px] leading-[1.05] tracking-[0.04em]',
    digits: 'text-[21px] tracking-[0.02em]',
    letter: 'text-[19px] mx-1.5 -mt-0.5',
    rightBox: 'w-[44px] border-l-[1.5px]',
    iranLabel: 'text-[7.5px] pt-0.5',
    provinceCode: 'text-[17px] pb-0.5',
    screw: 'w-[3px] h-[3px]',
  },
  compact: {
    outer: 'h-[40px] w-[182px] rounded-[4px] border-[1.5px]',
    band: 'w-[21px] px-0.5 py-0.5',
    flag: 'w-[12px] h-[7px]',
    irText: 'text-[4.2px] leading-[1.02] tracking-[0.03em]',
    digits: 'text-[17px] tracking-[0.02em]',
    letter: 'text-[15.5px] mx-1',
    rightBox: 'w-[36px] border-l-[1.5px]',
    iranLabel: 'text-[6.5px] pt-0.5',
    provinceCode: 'text-[14px] pb-0.5',
    screw: 'w-[2.5px] h-[2.5px]',
  },
} as const;

export function IranianPlate({ parsed, size = 'card', className = '' }: IranianPlateProps) {
  const cfg = SIZE_CONFIG[size];
  const isYellowPlate = parsed.styleVariant === 'public' || parsed.styleVariant === 'taxi';

  const faceBackground = isYellowPlate
    ? 'bg-gradient-to-b from-[#FFE05E] via-[#F5C623] to-[#E3B214]'
    : 'bg-gradient-to-b from-[#FFFFFF] via-[#FBFDFE] to-[#EEF1F6]';

  const plateShadow =
    size === 'hero'
      ? 'shadow-[0_1px_1px_rgba(15,23,42,0.16),0_6px_14px_-4px_rgba(15,23,42,0.18),0_20px_38px_-14px_rgba(15,23,42,0.32),0_0_0_1px_rgba(255,255,255,0.65),inset_0_1px_0_rgba(255,255,255,0.95)]'
      : 'shadow-[0_1px_2px_rgba(15,23,42,0.14),0_6px_14px_-6px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.92)]';

  return (
    <div
      dir="ltr"
      aria-label={`Iranian license plate ${parsed.persianFormatted}, Iran ${parsed.persianProvinceCode} (${parsed.rawCode})`}
      className={`relative inline-flex items-stretch overflow-hidden border-[#111622] select-none shrink-0 ${faceBackground} ${plateShadow} ${cfg.outer} ${className}`}
    >
      {/* Left Official Cobalt Blue Band (#16337e) */}
      <div
        className={`flex flex-col items-center justify-between bg-[#16337E] text-white shrink-0 ${cfg.band}`}
      >
        {/* Crisp Iranian Flag */}
        <svg
          viewBox="0 0 24 15"
          className={`${cfg.flag} rounded-[1px] shadow-[0_0_0_0.5px_rgba(255,255,255,0.28)] shrink-0`}
          aria-hidden="true"
        >
          <rect width="24" height="5" y="0" fill="#239F40" />
          <rect width="24" height="5" y="5" fill="#FFFFFF" />
          <rect width="24" height="5" y="10" fill="#DA0000" />
          {/* Minimalist stylized central emblem */}
          <circle cx="12" cy="7.5" r="1.45" fill="none" stroke="#DA0000" strokeWidth="0.7" />
          <line x1="12" y1="5.8" x2="12" y2="9.2" stroke="#DA0000" strokeWidth="0.65" />
        </svg>

        <div className={`font-sans font-bold text-center uppercase text-white/95 ${cfg.irText}`}>
          <div>I.R.</div>
          <div>IRAN</div>
        </div>
      </div>

      {/* Center Stamped Persian Plate Face (2 digits + 1 letter + 3 digits) */}
      <div className="relative flex-1 flex items-center justify-center px-2 text-[#0D111A] font-persian font-extrabold leading-none">
        {/* Subtle embossed top metallic highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-white/75"
        />
        {/* Mounting rivet micro-dots on hero size */}
        {size === 'hero' && (
          <>
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute left-2 top-2 rounded-full bg-black/15 shadow-[inset_0_1px_1px_rgba(0,0,0,0.25)] ${cfg.screw}`}
            />
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute right-2 top-2 rounded-full bg-black/15 shadow-[inset_0_1px_1px_rgba(0,0,0,0.25)] ${cfg.screw}`}
            />
          </>
        )}

        <span className={`tabular-nums ${cfg.digits}`}>{parsed.persianLeftTwo}</span>
        <span className={`font-extrabold ${cfg.letter}`}>{parsed.persianLetter}</span>
        <span className={`tabular-nums ${cfg.digits}`}>{parsed.persianRightThree}</span>
      </div>

      {/* Right Separated Iran Province Code Box */}
      <div
        className={`flex flex-col items-center justify-between border-[#141821] text-[#0D111A] font-persian shrink-0 ${cfg.rightBox}`}
      >
        <span className={`font-bold leading-none tracking-tight text-[#1A202E] ${cfg.iranLabel}`}>
          ایران
        </span>
        <span className={`font-extrabold leading-none tabular-nums ${cfg.provinceCode}`}>
          {parsed.persianProvinceCode}
        </span>
      </div>
    </div>
  );
}
