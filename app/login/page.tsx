import { Suspense } from 'react';
import { LoginForm } from '@/components/console/LoginForm';
import { MprntLogo } from '@/components/MprntLogo';

const POINTS = [
  ['I.', 'Every partner, QR point, printer and person.'],
  ['II.', 'Bank, UPI and rates for each shop, and who set them.'],
  ['III.', 'Paid jobs that have not printed, before they become refunds.'],
];

export default function LoginPage() {
  return (
    <main className="grid min-h-[100dvh] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* The front page of the ledger: forest green ground, ruled in paper. */}
      <section className="relative flex flex-col justify-between bg-[#0F3B26] px-6 pb-6 pt-[max(env(safe-area-inset-top),1.5rem)] text-[#F4F1E8] md:px-14 lg:py-14">
        <div className="flex items-center justify-between border-b border-[#F4F1E8]/30 pb-4">
          <MprntLogo variant="full" className="h-9 w-auto text-[#F4F1E8] lg:h-11" />
          <span className="hidden font-mono text-[11px] uppercase tracking-[0.18em] text-[#86DEA8] md:inline">Admin console</span>
        </div>

        <div className="hidden max-w-xl lg:block">
          <h1 className="text-[60px] font-normal leading-[1.02] tracking-tight">
            Every shop, printer and rupee, <span className="italic text-[#86DEA8]">accounted for.</span>
          </h1>
          <ol className="mt-12 border-t border-[#F4F1E8]/30">
            {POINTS.map(([n, t]) => (
              <li key={n} className="grid grid-cols-[48px_1fr] border-b border-[#F4F1E8]/30 py-4 text-[16px] text-[#F4F1E8]/85">
                <span className="serif text-[#86DEA8]">{n}</span>
                {t}
              </li>
            ))}
          </ol>
        </div>

        <p className="hidden font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#F4F1E8]/55 lg:block">For MPRNT platform operators only</p>
      </section>

      <section className="flex items-start justify-center bg-bg px-5 pb-10 pt-10 md:items-center md:pt-0">
        <div className="w-full max-w-[400px]">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-mute">Operators</p>
          <h2 className="mt-2 text-[40px] font-medium leading-none text-ink">Sign in</h2>
          <div className="mb-7 mt-4 border-b-[3px] border-double border-ink/80" />
          <Suspense fallback={<div className="h-72" />}>
            <LoginForm />
          </Suspense>
          <p className="mt-6 border-t border-line pt-4 text-[12.5px] leading-relaxed text-mute">Sign-in attempts, and every change made here, are recorded.</p>
        </div>
      </section>
    </main>
  );
}
