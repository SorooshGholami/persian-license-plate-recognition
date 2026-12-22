import type { CharacterGlyph, ParsedIranianPlate } from '../types/anpr';

interface CroppedPlatePreviewProps {
  parsed: ParsedIranianPlate;
  imageUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Displays the real OpenCV cropped license plate image when captured by the
 * TensorFlow pipeline, falling back to a realistic optical preview when absent.
 */
export function CroppedPlatePreview({
  parsed,
  imageUrl,
  size = 'md',
  className = '',
}: CroppedPlatePreviewProps) {
  const isYellow = parsed.styleVariant === 'public' || parsed.styleVariant === 'taxi';

  const dims =
    size === 'sm'
      ? { wrap: 'h-[36px] w-[116px]', plate: 'h-[24px] w-[96px]', band: 'w-[11px]', num: 'text-[11px]', let: 'text-[10px] mx-0.5', prov: 'w-[20px]', iran: 'text-[4px]', pnum: 'text-[8.5px]' }
      : size === 'lg'
        ? { wrap: 'h-[116px] w-full', plate: 'h-[66px] w-[280px] sm:w-[308px]', band: 'w-[34px]', num: 'text-[27px]', let: 'text-[24px] mx-1.5', prov: 'w-[54px]', iran: 'text-[9px]', pnum: 'text-[22px]' }
        : { wrap: 'h-[76px] w-full', plate: 'h-[44px] w-[184px]', band: 'w-[21px]', num: 'text-[17px]', let: 'text-[15px] mx-1', prov: 'w-[35px]', iran: 'text-[6.5px]', pnum: 'text-[13.5px]' };

  if (imageUrl) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden rounded-[7px] bg-[#11151E] border border-[#252E3E] select-none p-1 ${dims.wrap} ${className}`}
      >
        <img
          src={imageUrl}
          alt={`Cropped plate ${parsed.rawCode}`}
          className="max-h-full max-w-full object-contain rounded-[3px] transition-transform duration-300 group-hover:scale-[1.04]"
        />
      </div>
    );
  }

  return (
    <div
      dir="ltr"
      className={`relative flex items-center justify-center overflow-hidden rounded-[5px] bg-gradient-to-br from-[#2B303A] via-[#1E222A] to-[#292E38] select-none ${dims.wrap} ${className}`}
    >
      {/* Subtle daylight optical lens vignette & grille texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.2) 0%, rgba(0,0,0,0.55) 100%)',
        }}
      />

      {/* Extracted plate with slight real-world camera perspective & daylight sheen */}
      <div
        className={`relative flex items-stretch overflow-hidden rounded-[2px] border border-[#1C212B]/90 shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${
          isYellow ? 'bg-[#E9C13A]' : 'bg-[#EAECEF]'
        } ${dims.plate}`}
        style={{ transform: 'perspective(380px) rotateX(5deg) rotateZ(-0.6deg)' }}
      >
        <div className={`bg-[#19357A] flex flex-col items-center justify-between py-[2px] shrink-0 ${dims.band}`}>
          <div className="w-[65%] h-[22%] flex flex-col overflow-hidden opacity-90">
            <span className="flex-1 bg-[#269B42]" />
            <span className="flex-1 bg-[#F2F4F7]" />
            <span className="flex-1 bg-[#CF2626]" />
          </div>
          <span className="text-[4px] font-sans font-bold text-white/80 tracking-tighter leading-none">
            IR
          </span>
        </div>

        <div className="flex-1 flex items-center justify-center font-persian font-extrabold text-[#161922]/90 leading-none tracking-tight">
          <span className={dims.num}>{parsed.persianLeftTwo}</span>
          <span className={dims.let}>{parsed.persianLetter}</span>
          <span className={dims.num}>{parsed.persianRightThree}</span>
        </div>

        <div className={`border-l border-[#1C212B]/70 flex flex-col items-center justify-center font-persian text-[#161922]/90 shrink-0 ${dims.prov}`}>
          <span className={`font-bold leading-none ${dims.iran}`}>ایران</span>
          <span className={`font-extrabold leading-none mt-0.5 ${dims.pnum}`}>
            {parsed.persianProvinceCode}
          </span>
        </div>

        {/* Subtle glare reflection across metal plate */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/25 to-transparent"
        />
      </div>
    </div>
  );
}

interface OcrSegmentationPreviewProps {
  glyphs: CharacterGlyph[];
  imageUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Displays the real OpenCV + VGG character-box segmentation image when
 * available, falling back to a calibrated glyph-box visualizer.
 */
export function OcrSegmentationPreview({
  glyphs,
  imageUrl,
  size = 'md',
  className = '',
}: OcrSegmentationPreviewProps) {
  const dims =
    size === 'sm'
      ? { wrap: 'h-[36px] w-[116px] px-1 gap-[2px]', box: 'h-[22px] text-[10px]', showIdx: false, barH: 'h-[2px]' }
      : size === 'lg'
        ? { wrap: 'h-[116px] w-full px-4 gap-1.5', box: 'h-[62px] text-[25px]', showIdx: true, barH: 'h-[3px]' }
        : { wrap: 'h-[76px] w-full px-2 gap-1', box: 'h-[42px] text-[15px]', showIdx: true, barH: 'h-[2.5px]' };

  if (imageUrl) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden rounded-[7px] bg-[#11151E] border border-[#252E3E] select-none p-1 ${dims.wrap} ${className}`}
      >
        <img
          src={imageUrl}
          alt="OCR character segmentation boxes"
          className="max-h-full max-w-full object-contain rounded-[3px] transition-transform duration-300 group-hover:scale-[1.04]"
        />
      </div>
    );
  }

  return (
    <div
      dir="ltr"
      className={`relative flex items-center justify-center overflow-hidden rounded-[5px] bg-[#14171F] border border-[#252B38] select-none ${dims.wrap} ${className}`}
    >
      {/* Subtle optical calibration grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
          backgroundSize: size === 'lg' ? '16px 16px' : '10px 10px',
        }}
      />

      {glyphs.map((glyph, idx) => {
        const isHigh = glyph.confidence >= 97;
        const isMid = glyph.confidence >= 94 && glyph.confidence < 97;
        const borderClass =
          glyph.role === 'letter'
            ? 'border-[#60A5FA]/80 bg-[#1D4ED8]/15'
            : isHigh
              ? 'border-[#60A5FA]/80 bg-[#2563EB]/16'
              : isMid
                ? 'border-[#F87171]/80 bg-[#DC2626]/14'
                : 'border-[#EF4444]/85 bg-[#B91C1C]/16';

        const barColor =
          glyph.role === 'letter'
            ? 'bg-[#60A5FA]'
            : isHigh
              ? 'bg-[#60A5FA]'
              : isMid
                ? 'bg-[#F87171]'
                : 'bg-[#EF4444]';

        // Visual separator gap before the 2-digit province box (indices 6, 7)
        const extraMargin = idx === 6 ? (size === 'sm' ? 'ml-1' : 'ml-2') : '';

        return (
          <div
            key={`${glyph.index}-${glyph.latinClass}`}
            className={`relative flex-1 flex flex-col items-center justify-center rounded-[2px] border font-persian font-bold text-[#F8FAFC] leading-none ${borderClass} ${dims.box} ${extraMargin}`}
          >
            {dims.showIdx && (
              <span className="absolute -top-[1px] left-[2px] text-[7px] font-mono text-white/55 leading-none">
                {idx + 1}
              </span>
            )}
            <span className="relative z-10">{glyph.persianChar}</span>
            <span
              aria-hidden="true"
              className={`absolute inset-x-0 bottom-0 ${dims.barH} ${barColor}`}
              style={{ opacity: 0.9 }}
            />
          </div>
        );
      })}
    </div>
  );
}
