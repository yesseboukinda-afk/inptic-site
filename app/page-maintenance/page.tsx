import Link from 'next/link';
import { Wrench } from 'lucide-react';

export default function PageMaintenancePage() {
  return (
    <main className="mx-auto flex min-h-[68vh] w-full max-w-3xl items-center justify-center px-4 py-16">
      <section className="w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl sm:p-12">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-blue-700">
          <Wrench size={30} aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-2xl font-bold text-slate-900 sm:text-3xl">
          Page en cours de maintenance
        </h1>
        <p className="mx-auto mt-4 max-w-xl leading-7 text-slate-600">
          Cette page est temporairement indisponible. Nos équipes travaillent actuellement à sa mise à jour.
          Merci de revenir plus tard.
        </p>
        <Link
          href="/"
          className="mt-8 inline-flex items-center justify-center rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          Retour à l’accueil
        </Link>
      </section>
    </main>
  );
}
