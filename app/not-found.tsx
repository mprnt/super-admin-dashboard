import Link from 'next/link';

export const metadata = {
  title: 'Page not found - MPRNT Platform',
};

export default function NotFound() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-bg px-6 py-12 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-mute">404</p>
      <h1 className="text-3xl font-semibold text-ink">Page not found</h1>
      <p className="max-w-sm text-sm text-mute">
        This page doesn&apos;t exist on the platform console.
      </p>
      <Link
        href="/"
        className="rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-brand-ink hover:opacity-90"
      >
        Back to the console
      </Link>
    </main>
  );
}
