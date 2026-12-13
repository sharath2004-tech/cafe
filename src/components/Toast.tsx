import { useRef, useState } from 'react';
import { X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  message: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

function SwipeableToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef<number | null>(null);

  let style = 'bg-[#FFFFFF] text-[#2B1B12] border-[#E3D5BE]';
  let badgeStyle = 'bg-[#FDF4E7] text-[#6E1414]';

  if (toast.type === 'success') {
    style = 'bg-[#EAF5EE] text-[#256044] border-[#256044]/20';
    badgeStyle = 'bg-[#256044] text-[#FFFFFF]';
  } else if (toast.type === 'warning') {
    style = 'bg-[#FFF2D1] text-[#825400] border-[#825400]/20';
    badgeStyle = 'bg-[#825400] text-[#FFFFFF]';
  } else if (toast.type === 'error') {
    style = 'bg-[#FDECEC] text-[#AD3030] border-[#AD3030]/20';
    badgeStyle = 'bg-[#AD3030] text-[#FFFFFF]';
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    startXRef.current = e.clientX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startXRef.current === null) return;
    setOffsetX(e.clientX - startXRef.current);
  };

  const handlePointerUp = () => {
    if (startXRef.current === null) return;
    const swiped = Math.abs(offsetX) > 70;
    startXRef.current = null;
    setDragging(false);
    if (swiped) {
      setOffsetX(offsetX > 0 ? 360 : -360);
      window.setTimeout(() => onDismiss(toast.id), 130);
    } else {
      setOffsetX(0);
    }
  };

  const opacity = Math.max(0.15, 1 - Math.abs(offsetX) / 220);

  return (
    <div
      role="alert"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{
        transform: `translateX(${offsetX}px)`,
        opacity,
        touchAction: 'pan-y',
      }}
      className={`pointer-events-auto select-none cursor-grab active:cursor-grabbing flex items-start gap-3 p-3 rounded-lg border shadow-lg text-[14px] leading-[20px] ${
        dragging ? '' : 'transition-all duration-150'
      } ${style}`}
    >
      <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 ${badgeStyle}`}>
        {toast.type}
      </span>
      <p className="flex-1 font-medium">{toast.message}</p>
      <button
        onClick={() => onDismiss(toast.id)}
        className="text-current opacity-70 hover:opacity-100 p-1.5 rounded hover:bg-black/5 shrink-0"
        aria-label="Dismiss notification"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function ToastContainer({ toasts, onDismiss }: ToastProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-16 md:bottom-4 left-4 right-4 sm:right-auto md:left-[88px] lg:left-[216px] z-[60] flex flex-col gap-2 pointer-events-none max-w-sm">
      {toasts.map((toast) => (
        <SwipeableToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

export const Toast = ToastContainer;
