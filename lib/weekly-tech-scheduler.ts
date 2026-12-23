import { sendWeeklyTechDigest } from '@/lib/newsletter';
import { getLibrevilleWeek } from '@/lib/newsletter-schedule';

type SchedulerState = {
  interval: ReturnType<typeof setInterval> | null;
  lastWeekOf: string | null;
};

const globalState = globalThis as typeof globalThis & {
  __inpticWeeklyTechScheduler?: SchedulerState;
};

export function registerWeeklyTechScheduler() {
  if (globalState.__inpticWeeklyTechScheduler?.interval) return;

  const state: SchedulerState = {
    interval: null,
    lastWeekOf: null,
  };
  globalState.__inpticWeeklyTechScheduler = state;

  const checkSchedule = async () => {
    const week = getLibrevilleWeek(new Date());
    if (!week.isScheduledTime || state.lastWeekOf === week.weekOf) return;

    state.lastWeekOf = week.weekOf;
    try {
      const result = await sendWeeklyTechDigest();
      console.log('[Weekly tech digest] Scheduled send result:', result.status);
    } catch (error) {
      console.error(
        '[Weekly tech digest] Scheduled send failed:',
        error instanceof Error ? error.message : 'UNKNOWN_ERROR',
      );
    }
  };

  void checkSchedule();
  state.interval = setInterval(() => {
    void checkSchedule();
  }, 60_000);
}
