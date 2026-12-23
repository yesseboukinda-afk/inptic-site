const NEWSLETTER_TIME_ZONE = 'Africa/Libreville';

export type LibrevilleWeek = {
  weekOf: string;
  start: Date;
  end: Date;
  isFriday: boolean;
  isScheduledTime: boolean;
};

export function getLibrevilleWeek(now: Date, completedWeek = false): LibrevilleWeek {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: NEWSLETTER_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    dateParts.find((item) => item.type === type)?.value || '';
  const year = Number(part('year'));
  const month = Number(part('month'));
  const day = Number(part('day'));
  const weekday = part('weekday');
  const hour = Number(part('hour'));
  const minute = Number(part('minute'));
  const todayUtc = new Date(Date.UTC(year, month - 1, day));
  const daysSinceMonday = (todayUtc.getUTCDay() + 6) % 7;
  const mondayUtc = new Date(Date.UTC(year, month - 1, day - daysSinceMonday));
  const isFriday = weekday === 'Fri';
  const isScheduledTime = isFriday && hour === 17 && minute === 0;
  if (completedWeek && daysSinceMonday < 4) {
    mondayUtc.setUTCDate(mondayUtc.getUTCDate() - 7);
  }
  const weekOf = [
    mondayUtc.getUTCFullYear(),
    String(mondayUtc.getUTCMonth() + 1).padStart(2, '0'),
    String(mondayUtc.getUTCDate()).padStart(2, '0'),
  ].join('-');
  const fridayEnd = new Date(
    mondayUtc.getTime() + 4 * 24 * 60 * 60 * 1000 + 23 * 60 * 60 * 1000 - 1,
  );

  return {
    weekOf,
    start: new Date(mondayUtc.getTime() - 60 * 60 * 1000),
    end: completedWeek && !isFriday ? fridayEnd : now,
    isFriday,
    isScheduledTime,
  };
}
