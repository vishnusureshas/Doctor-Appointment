// Timezone helpers (guide §41). All DB datetimes are UTC; schedules are
// wall-clock HH:mm strings + an IANA timezone; appointments keep their timezone.

// Convert a wall-clock date + time in a specific IANA timezone to a UTC Date.
export function zonedToUtc(date: string, time: string, timezone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  // Build a UTC guess then correct by the zone offset at that instant.
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const offset = getZoneOffsetMs(guess, timezone);
  return new Date(guess.getTime() - offset);
}

function getZoneOffsetMs(instant: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = Object.fromEntries(dtf.formatToParts(instant).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(
    +parts.year,
    +parts.month - 1,
    +parts.day,
    +parts.hour === 24 ? 0 : +parts.hour,
    +parts.minute,
    +parts.second,
  );
  return asUtc - instant.getTime();
}

export const apptInstant = (a: {
  appointmentDate: Date;
  startTime: string;
  timezone: string;
}) => zonedToUtc(a.appointmentDate.toISOString().slice(0, 10), a.startTime, a.timezone);
