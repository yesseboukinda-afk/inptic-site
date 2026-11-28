export function getLibrevilleWeek(
  now: Date,
  completedWeek?: boolean,
): {
  weekOf: string;
  start: Date;
  end: Date;
  isFriday: boolean;
  isScheduledTime: boolean;
};
