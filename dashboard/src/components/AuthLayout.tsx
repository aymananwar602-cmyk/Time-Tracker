import type { ReactNode } from 'react';
import { Logo } from './Shell';

/** A working day as a dial: planned hours as the track, worked time in mint, the break as a gap. */
function Dial() {
  const arc = (from: number, to: number, radius: number) => {
    const point = (hour: number) => {
      const angle = ((hour / 12) * 360 - 90) * (Math.PI / 180);
      return `${200 + radius * Math.cos(angle)} ${200 + radius * Math.sin(angle)}`;
    };
    return `M${point(from)}A${radius} ${radius} 0 ${to - from > 6 ? 1 : 0} 1 ${point(to)}`;
  };
  return (
    <svg viewBox="0 0 400 400" className="w-full max-w-[27rem]" aria-hidden fill="none" strokeLinecap="round">
      {Array.from({ length: 60 }, (_, index) => (
        <line
          key={index}
          x1="200"
          y1="14"
          x2="200"
          y2={index % 5 === 0 ? 30 : 21}
          stroke="#5B91A3"
          strokeOpacity={index % 5 === 0 ? 0.9 : 0.4}
          strokeWidth={index % 5 === 0 ? 2.5 : 1.5}
          transform={`rotate(${index * 6} 200 200)`}
        />
      ))}
      <path d={arc(9, 17.5, 140)} stroke="#2F4A63" strokeWidth="34" />
      <path d={arc(9.05, 12.9, 140)} stroke="#CFEAE0" strokeWidth="18" />
      <path d={arc(13.75, 16.2, 140)} stroke="#CFEAE0" strokeWidth="18" />
      <path d="M200 200 L200 118" stroke="#EEF6F4" strokeWidth="7" transform="rotate(126 200 200)" />
      <path d="M200 200 L200 88" stroke="#5B91A3" strokeWidth="4.5" transform="rotate(72 200 200)" />
      <circle cx="200" cy="200" r="9" fill="#EEF6F4" />
    </svg>
  );
}

export function AuthLayout({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="m-4 hidden place-items-center rounded-[2rem] border border-line bg-[#131b2b] bg-[radial-gradient(50rem_40rem_at_20%_0%,#2f4a63,transparent_70%)] p-12 lg:grid">
        <Dial />
      </div>
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="m-auto w-full max-w-sm py-10">
          <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-2 mb-8 text-soft">{intro}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
