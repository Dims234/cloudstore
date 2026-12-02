import { useState } from 'react';
import { HardDrive, Layers, Wifi } from 'lucide-react';

interface ProductVisualProps {
  imageUrl: string;
  name: string;
  className?: string;
}

export function ProductVisual({ imageUrl, name, className = '' }: ProductVisualProps) {
  const [hasError, setHasError] = useState(false);

  if (imageUrl === 'svg:router') {
    return (
      <div
        className={`relative flex items-center justify-center bg-[#F1F3F5] overflow-hidden ${className}`}
        aria-label={name}
      >
        <div className="flex flex-col items-center gap-3 text-slate-700">
          <div className="w-24 h-24 rounded-2xl bg-white border border-slate-200 flex items-center justify-center shadow-xs">
            <Wifi className="w-10 h-10 text-slate-800 stroke-[1.5]" />
          </div>
          <span className="text-[11px] font-mono-tabular tracking-wider uppercase text-slate-500">
            Wi-Fi 7 · 10GbE Mesh
          </span>
        </div>
      </div>
    );
  }

  if (imageUrl === 'svg:deskmat') {
    return (
      <div
        className={`relative flex items-center justify-center bg-[#EDEBE7] overflow-hidden ${className}`}
        aria-label={name}
      >
        <div className="flex flex-col items-center gap-3 text-slate-700">
          <div className="w-32 h-20 rounded-xl bg-[#27272A] border border-slate-700 flex items-center justify-center shadow-xs">
            <Layers className="w-8 h-8 text-slate-200 stroke-[1.5]" />
          </div>
          <span className="text-[11px] font-mono-tabular tracking-wider uppercase text-slate-600">
            900 × 400 mm Merino Wool
          </span>
        </div>
      </div>
    );
  }

  if (!imageUrl || imageUrl === 'svg:hardware' || hasError) {
    return (
      <div
        className={`relative flex items-center justify-center bg-[#F3F4F6] overflow-hidden ${className}`}
        aria-label={name}
      >
        <div className="flex flex-col items-center gap-2 text-slate-500 px-4 text-center">
          <HardDrive className="w-9 h-9 text-slate-600 stroke-[1.5]" />
          <span className="text-xs font-medium text-slate-600 line-clamp-1">{name}</span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover w-full h-full ${className}`}
    />
  );
}
