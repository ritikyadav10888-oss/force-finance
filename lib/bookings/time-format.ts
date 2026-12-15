/**
 * Booking times are "HH:MM" on the booking date. Venues stay open past midnight, so a
 * night's late slots are stored on the same date as "24:00".."26:00" (12am-2am of the
 * next morning); this keeps one evening's bookings, schedule and clash checks together.
 */
export const OPENING_TIME = "06:00";
export const CLOSING_TIME = "26:00";

export function timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
}

/** "18:30" -> "6:30 pm", "24:00" -> "12:00 am (midnight)", "25:30" -> "1:30 am (next day)". */
export function formatBookingTime(time: string): string {
    const total = timeToMinutes(time);
    if (!Number.isFinite(total)) return time;
    const hour = Math.floor(total / 60) % 24;
    const minutes = total % 60;
    const label = `${hour % 12 === 0 ? 12 : hour % 12}:${String(minutes).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
    if (total === 24 * 60) return `${label} (midnight)`;
    return total > 24 * 60 ? `${label} (next day)` : label;
}
