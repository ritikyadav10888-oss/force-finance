export function getTodayDateString(): string {
    const parts = new Intl.DateTimeFormat("en", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(new Date());
    const dateParts = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

    return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

export function parseDate(value: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return "";
    }

    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year
        && date.getUTCMonth() === month - 1
        && date.getUTCDate() === day
        ? value
        : "";
}

export function getBookingDateRange(startDateParam: string, endDateParam: string) {
    const startDate = parseDate(startDateParam);
    const endDate = parseDate(endDateParam);

    if (!startDate && !endDate) {
        const today = getTodayDateString();
        return { startDate: today, endDate: today };
    }

    return { startDate, endDate };
}
