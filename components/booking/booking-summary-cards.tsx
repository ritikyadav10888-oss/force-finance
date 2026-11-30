import type { BookingSummary } from "@/lib/bookings/get-booking-summary";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

export function BookingSummaryCards({
    summary,
    startDate,
    endDate,
}: {
    summary: BookingSummary;
    startDate: string;
    endDate: string;
}) {
    const bookedHours = Math.floor(summary.bookedMinutes / 60);
    const remainingMinutes = summary.bookedMinutes % 60;
    const dateRange =
        startDate && endDate
            ? `${startDate} to ${endDate}`
            : startDate
              ? `From ${startDate}`
              : endDate
                ? `Through ${endDate}`
                : "All dates";

    return (
        <section aria-label="Booking summary" className="space-y-3">
            <p className="text-sm text-slate-500">Summary for {dateRange}</p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard
                    label="Total bookings"
                    value={summary.bookingCount.toLocaleString("en-IN")}
                    detail="Bookings in selected range"
                />
                <SummaryCard
                    label="Collected"
                    value={currencyFormatter.format(summary.amountCollected)}
                    detail="All payment methods"
                />
                <SummaryCard
                    label="Pending to collect"
                    value={currencyFormatter.format(summary.pendingAmount)}
                    detail="Outstanding booking balances"
                />
                <SummaryCard
                    label="Hours booked"
                    value={`${bookedHours}h ${remainingMinutes}m`}
                    detail="Across all matching bookings"
                />
            </div>
        </section>
    );
}

function SummaryCard({
    label,
    value,
    detail,
}: {
    label: string;
    value: string;
    detail: string;
}) {
    return (
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-600">{label}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
            <p className="mt-1 text-xs text-slate-500">{detail}</p>
        </article>
    );
}
