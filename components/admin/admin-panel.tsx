import Link from "next/link";

import { AutoRefresh } from "@/components/booking/auto-refresh";
import { AutoSubmitDateInput } from "@/components/booking/auto-submit-fields";

import { OPEN_HOURS_PER_GROUND, type VenueOverview } from "@/lib/bookings/venue-overview";

const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

function shiftDate(date: string, days: number): string {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function formatLongDate(date: string): string {
    const [year, month, day] = date.split("-").map(Number);
    return new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatHours(hours: number): string {
    return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}

const navButton =
    "rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50";

export function AdminPanel({
    venues,
    date,
    today,
}: {
    venues: VenueOverview[];
    date: string;
    today: string;
}) {
    const totalGrounds = venues.reduce((sum, venue) => sum + venue.groundCount, 0);
    const totalBookings = venues.reduce((sum, venue) => sum + venue.bookingCount, 0);
    const totalAmount = venues.reduce((sum, venue) => sum + venue.bookingTotal, 0);

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <AutoRefresh />
            <div className="mx-auto max-w-6xl space-y-6">
                <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">Venues</p>
                        <h1 className="mt-2 text-3xl font-bold text-slate-900">Facilities &amp; bookings</h1>
                        <p className="mt-1 text-slate-600">
                            {formatLongDate(date)}
                            {date === today && (
                                <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                                    Today
                                </span>
                            )}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                        <Link className={navButton} href={`/admin?date=${shiftDate(date, -1)}`}>
                            ← Previous day
                        </Link>
                        <Link className={navButton} href="/admin">
                            Today
                        </Link>
                        <Link className={navButton} href={`/admin?date=${shiftDate(date, 1)}`}>
                            Next day →
                        </Link>
                        <form action="/admin" className="flex items-end gap-2" method="get">
                            <label className="text-sm font-medium text-slate-700">
                                <span className="sr-only">Date</span>
                                <AutoSubmitDateInput
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                                    defaultValue={date}
                                    key={`date-${date}`}
                                    name="date"
                                />
                            </label>
                            <button
                                className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                                type="submit"
                            >
                                Show
                            </button>
                        </form>
                    </div>
                </header>

                <section className="grid gap-3 sm:grid-cols-3" aria-label="Summary for the selected date">
                    <SummaryCard label="Venues" value={String(venues.length)} hint={`${totalGrounds} grounds in total`} />
                    <SummaryCard label="Bookings on this date" value={String(totalBookings)} hint="across all venues" />
                    <SummaryCard label="Booking value" value={currency.format(totalAmount)} hint="total of this date's bookings" />
                </section>

                {venues.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                        No venues have been added yet.
                    </div>
                ) : (
                    <div className="grid gap-4 lg:grid-cols-2">
                        {venues.map((venue) => (
                            <VenueCard date={date} key={venue.id} venue={venue} />
                        ))}
                    </div>
                )}
            </div>
        </main>
    );
}

function SummaryCard({ label, value, hint }: { label: string; value: string; hint: string }) {
    return (
        <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
            <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
        </div>
    );
}

function VenueCard({ venue, date }: { venue: VenueOverview; date: string }) {
    const bookingsHref =
        venue.groundIds.length > 0
            ? `/admin/bookings?startDate=${date}&endDate=${date}&ground=${venue.groundIds.join(",")}`
            : null;

    return (
        <article className="flex flex-col rounded-2xl bg-white shadow-sm">
            <div className="border-b border-slate-100 px-6 py-5">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-lg font-bold text-slate-900">{venue.name}</h2>
                        {venue.address && <p className="mt-0.5 text-sm text-slate-500">{venue.address}</p>}
                    </div>
                    <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-slate-900">
                            {venue.bookingCount} {venue.bookingCount === 1 ? "booking" : "bookings"}
                        </p>
                        <p className="text-xs text-slate-500">{currency.format(venue.bookingTotal)}</p>
                    </div>
                </div>
                {venue.facilities.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-2" aria-label="Facilities">
                        {venue.facilities.map((facility) => (
                            <li
                                className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-medium text-indigo-700"
                                key={facility.label}
                            >
                                {facility.label} <span className="font-bold">{facility.groundCount}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {venue.facilities.length === 0 ? (
                <p className="flex-1 px-6 py-5 text-sm text-slate-500">
                    No facilities added yet.{" "}
                    <Link className="font-medium text-indigo-700 hover:underline" href="/admin/create-ground">
                        Add grounds
                    </Link>
                </p>
            ) : (
                <div className="flex-1 overflow-x-auto px-6 py-4">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                                <th className="pb-2 font-semibold">Facility</th>
                                <th className="pb-2 text-right font-semibold">Grounds</th>
                                <th className="pb-2 text-right font-semibold">Bookings</th>
                                <th className="pb-2 pl-4 font-semibold">Booked hours</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {venue.facilities.map((facility) => {
                                const capacity = facility.groundCount * OPEN_HOURS_PER_GROUND;
                                const percent = capacity > 0 ? Math.min(100, (facility.bookedHours / capacity) * 100) : 0;

                                return (
                                    <tr key={facility.label}>
                                        <td className="py-2 font-medium text-slate-900">{facility.label}</td>
                                        <td className="py-2 text-right text-slate-700">{facility.groundCount}</td>
                                        <td className="py-2 text-right text-slate-700">{facility.bookingCount}</td>
                                        <td className="py-2 pl-4">
                                            <div className="flex items-center gap-2">
                                                <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                                                    <div
                                                        className="h-full rounded-full bg-indigo-500"
                                                        style={{ width: `${percent}%` }}
                                                    />
                                                </div>
                                                <span className="whitespace-nowrap text-xs text-slate-600">
                                                    {formatHours(facility.bookedHours)} of {capacity} hrs
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            <div className="flex flex-wrap gap-2 border-t border-slate-100 px-6 py-4">
                <Link
                    className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                    href={`/admin/schedule?turf=${venue.id}&date=${date}`}
                >
                    View schedule
                </Link>
                {bookingsHref && (
                    <Link
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        href={bookingsHref}
                    >
                        View bookings
                    </Link>
                )}
            </div>
        </article>
    );
}
