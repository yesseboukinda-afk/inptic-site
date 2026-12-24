 'use client';

 import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const INPTIC_TIME_ZONE = 'Africa/Libreville';
const INPTIC_SCHEDULE: Record<number, { open: number; close: number } | null> = {
  0: null,
  1: { open: 8 * 60, close: 15 * 60 + 30 },
  2: { open: 8 * 60, close: 15 * 60 + 30 },
  3: { open: 8 * 60, close: 15 * 60 + 30 },
  4: { open: 8 * 60, close: 15 * 60 + 30 },
  5: { open: 8 * 60, close: 15 * 60 + 30 },
  6: { open: 8 * 60, close: 12 * 60 },
};

function formatTime(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${String(hours).padStart(2, '0')} h ${String(remainingMinutes).padStart(2, '0')}`;
}

function getLibrevilleStatus(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: INPTIC_TIME_ZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;

  const weekdayName = getPart('weekday');
  const weekdays: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const weekday = weekdays[weekdayName ?? ''] ?? now.getDay();
  const currentMinutes =
    Number(getPart('hour') ?? '0') * 60 + Number(getPart('minute') ?? '0');
  const today = INPTIC_SCHEDULE[weekday];

  if (today && currentMinutes >= today.open && currentMinutes < today.close) {
    return {
      isOpen: true,
      label: `Ouvert jusqu’à ${formatTime(today.close)}`,
    };
  }

  for (let offset = 0; offset < 7; offset += 1) {
    const nextWeekday = (weekday + offset) % 7;
    const nextSchedule = INPTIC_SCHEDULE[nextWeekday];

    if (!nextSchedule) continue;
    if (offset === 0 && currentMinutes < nextSchedule.open) {
      return {
        isOpen: false,
        label: `Fermé · ouvre à ${formatTime(nextSchedule.open)}`,
      };
    }
    if (offset > 0) {
      const nextDayNames = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
      return {
        isOpen: false,
        label: `Fermé · ouvre ${nextDayNames[nextWeekday]} à ${formatTime(nextSchedule.open)}`,
      };
    }
  }

  return { isOpen: false, label: 'Fermé · consultez les horaires' };
}

export default function Contact() {
  const { t } = useTranslation();
  const [hoursStatus, setHoursStatus] = useState<{ isOpen: boolean; label: string } | null>(null);

  useEffect(() => {
    const updateHoursStatus = () => setHoursStatus(getLibrevilleStatus(new Date()));

    updateHoursStatus();
    const intervalId = window.setInterval(updateHoursStatus, 30_000);

    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="relative isolate overflow-hidden text-white">
          <img src="/banniere/page-contact.webp" alt="" fetchPriority="high" loading="eager" decoding="async" className="hero-image-reveal absolute inset-y-0 right-0 z-0 h-full w-3/5 scale-105 object-cover object-center brightness-105 saturate-105" aria-hidden="true" />
        <div className="absolute inset-0 z-[1]" style={{ backgroundImage: 'linear-gradient(90deg, rgba(7, 25, 55, 0.98) 0%, rgba(7, 25, 55, 0.88) 30%, rgba(7, 25, 55, 0.5) 50%, rgba(0, 142, 174, 0.16) 75%, rgba(0, 142, 174, 0.04) 100%)' }} aria-hidden="true" />
        <div className="relative z-20 mx-auto max-w-6xl px-4 py-20 md:px-8">
          <img src="/logoinptic.ico" alt="Logo INPTIC" className="mb-4 h-9 w-auto object-contain object-left" />
          <h1 className="text-4xl font-black md:text-6xl">{t('public.contactTitle')}</h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-300">
            {t('public.contactIntro')}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 md:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-600">{t('public.sendMessage')}</p>
            <h2 className="mt-3 text-3xl font-bold text-slate-900">{t('public.quickReply')}</h2>

            <form className="mt-8 space-y-5">
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">{t('public.name')}</label>
                  <input className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 outline-none transition focus:border-blue-500 focus:bg-white" placeholder={t('public.yourName')} />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">{t('public.email')}</label>
                  <input type="email" className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 outline-none transition focus:border-blue-500 focus:bg-white" placeholder={t('public.yourEmail')} />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">{t('public.phone')}</label>
                <input className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 outline-none transition focus:border-blue-500 focus:bg-white" placeholder={t('public.yourPhone')} />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">{t('public.message')}</label>
                <textarea rows={5} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 outline-none transition focus:border-blue-500 focus:bg-white" placeholder={t('public.describe')} />
              </div>

              <button type="button" className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-500">
                {t('public.send')}
              </button>
            </form>
          </div>

          <aside className="space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-600">{t('public.contactTitle')}</p>
              <h3 className="mt-3 text-2xl font-bold text-slate-900">{t('public.details')}</h3>

              <div className="mt-6 space-y-5 text-slate-700">
                <div>
                  <p className="font-semibold text-slate-900">{t('public.address')}</p>
                  <p className="mt-1">Feu tricolores gros bouquet, Libreville</p>
                  <p>Gabon</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-900">{t('public.phone')}</p>
                  <p className="mt-1">+241 065.67.96.86</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-900">{t('public.email')}</p>
                  <p className="mt-1">inptic@inptic-ga.org</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-900">{t('public.hours')}</p>
                  <p className="mt-1">{t('public.listening')}</p>
                  {hoursStatus && (
                    <p
                      className={`mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold ${
                        hoursStatus.isOpen
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                      role="status"
                      aria-live="polite"
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${hoursStatus.isOpen ? 'bg-emerald-500' : 'bg-rose-500'}`}
                        aria-hidden="true"
                      />
                      {hoursStatus.label}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <div className="p-6">
                <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-600">Nous trouver</p>
                <h3 className="mt-2 text-xl font-bold text-slate-900">Localisation de l’INPTIC</h3>
                <p className="mt-1 text-sm text-slate-600">Feu tricolores Gros Bouquet, Libreville, Gabon</p>
              </div>
              <iframe
                title="Carte centrée sur l’INPTIC à Libreville"
                src="https://www.google.com/maps?q=INPTIC%2C%20Libreville%2C%20Gabon&output=embed"
                className="block h-72 w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
              <a
                href="https://www.google.com/maps/search/?api=1&query=INPTIC%2C%20Libreville%2C%20Gabon"
                target="_blank"
                rel="noopener noreferrer"
                className="block px-6 py-4 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 hover:text-blue-900"
              >
                Ouvrir l’itinéraire dans Google Maps
              </a>
            </div>

          </aside>
        </div>
      </section>
    </main>
  );
}
