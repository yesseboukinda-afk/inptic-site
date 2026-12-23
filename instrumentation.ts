export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { registerWeeklyTechScheduler } = await import('@/lib/weekly-tech-scheduler');
    registerWeeklyTechScheduler();
  }
}
