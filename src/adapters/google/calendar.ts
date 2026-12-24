export interface CalendarSlot {
  startIso: string;
  endIso: string;
  available: boolean;
}

/**
 * Generates available booking slots for clinics, salons, restaurants, and demo calls.
 * Wire Google OAuth credentials (GOOGLE_OAUTH_CLIENT_ID/SECRET) to sync live Calendar events.
 */
export function suggestBookingSlots(dateYmd: string, durationMinutes = 30): CalendarSlot[] {
  const hours = [11, 12, 14, 16, 18, 19];
  return hours.map((h) => {
    const start = new Date(`${dateYmd}T${String(h).padStart(2, "0")}:00:00+05:30`);
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    return {
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      available: true,
    };
  });
}
