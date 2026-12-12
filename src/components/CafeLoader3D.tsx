interface CafeLoader3DProps {
  label?: string;
  sublabel?: string;
  fullScreen?: boolean;
}

export function CafeLoader3D({
  label = 'Loading…',
  sublabel = 'Urban Crave · Cloud POS',
  fullScreen = false,
}: CafeLoader3DProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        fullScreen
          ? 'min-h-screen w-full bg-[#FAF6EE] text-[#2B1B12] flex flex-col items-center justify-center p-6 select-none'
          : 'w-full py-14 flex flex-col items-center justify-center p-6 select-none'
      }
    >
      <div className="cafe-3d-scene flex flex-col items-center gap-4">
        <div className="cafe-3d-stage" aria-hidden="true">
          <div className="cafe-3d-ring cafe-3d-ring-outer" />
          <div className="cafe-3d-ring cafe-3d-ring-inner" />
          <div className="cafe-3d-cube">
            <div className="cafe-3d-face cafe-3d-face-front" />
            <div className="cafe-3d-face cafe-3d-face-back" />
            <div className="cafe-3d-face cafe-3d-face-right" />
            <div className="cafe-3d-face cafe-3d-face-left" />
            <div className="cafe-3d-face cafe-3d-face-top" />
            <div className="cafe-3d-face cafe-3d-face-bottom" />
          </div>
        </div>
        <div className="cafe-3d-shadow" aria-hidden="true" />
      </div>

      <div className="mt-5 text-center space-y-1">
        <div className="font-serif text-[17px] font-bold text-[#6E1414] tracking-tight">
          {label}
        </div>
        {sublabel && (
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B88635]">
            {sublabel}
          </div>
        )}
      </div>
    </div>
  );
}
