import Link from "next/link";

import { AutoRefresh } from "@/components/booking/auto-refresh";
import { AutoSubmitDateInput, AutoSubmitSelect } from "@/components/booking/auto-submit-fields";

import type { ScheduleBooking, ScheduleGroundGroup } from "@/lib/bookings/schedule";

const DAY_START_HOUR = 6;
const DAY_END_HOUR = 26; // open until 2am (stored as 26:00 on the booking date)
/** The grid uses half-hour rows: slot 12 = 6:00–6:30am, slot 47 = 11:30pm–12am. */
const SLOT_MINUTES = 30;
const DAY_START_SLOT = (DAY_START_HOUR * 60) / SLOT_MINUTES;
const DAY_END_SLOT = (DAY_END_HOUR * 60) / SLOT_MINUTES;

type TurfOption = { id: number; name: string | null };

type Cluster = {
    startSlot: number;
    endSlot: number;
    bookings: ScheduleBooking[];
};

function toMinutes(time: string): number {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
}

/** 6 -> "6am", 12 -> "12pm", 0 / 24 -> "12am" (matches the Excel sheets). */
function formatHour(hour: number): string {
    const normalized = hour % 24;
    const suffix = normalized < 12 ? "am" : "pm";
    return `${normalized % 12 === 0 ? 12 : normalized % 12}${suffix}`;
}

/** "18:30" -> "6:30pm", "18:00" -> "6pm". */
function formatTime(time: string): string {
    const [hours, minutes] = time.split(":").map(Number);
    const base = formatHour(hours);
    return minutes === 0 ? base : base.replace(/(am|pm)$/, `:${String(minutes).padStart(2, "0")}$1`);
}

function shiftDate(date: string, days: number): string {
    const [year, month, day] = date.split("-").map(Number);
    const shifted = new Date(Date.UTC(year, month - 1, day + days));
    return shifted.toISOString().slice(0, 10);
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

const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

/** 3 half-hour slots -> "1.5", 4 -> "2". */
function formatHalfHours(slotCount: number): string {
    const hours = slotCount / 2;
    return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}

/** Slot 13 -> "6:30am", slot 14 -> "7am"; slots after midnight are the next morning. */
function formatSlot(slot: number): string {
    const minutes = slot * SLOT_MINUTES;
    return formatTime(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
}

/**
 * Groups one ground's bookings into half-hour-aligned blocks. Bookings whose ranges touch
 * the same row share one cell, so a 6:30–7:30 booking fills exactly the 6:30 and 7:00 rows.
 */
function buildClusters(groundBookings: ScheduleBooking[], firstSlot: number): Cluster[] {
    const clusters: Cluster[] = [];

    for (const booking of [...groundBookings].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))) {
        const startSlot = Math.max(firstSlot, Math.floor(toMinutes(booking.startTime) / SLOT_MINUTES));
        const endSlot = Math.min(
            DAY_END_SLOT,
            Math.max(startSlot + 1, Math.ceil(toMinutes(booking.endTime) / SLOT_MINUTES)),
        );
        const last = clusters.at(-1);

        if (last && startSlot < last.endSlot) {
            last.endSlot = Math.max(last.endSlot, endSlot);
            last.bookings.push(booking);
        } else {
            clusters.push({ startSlot, endSlot, bookings: [booking] });
        }
    }

    return clusters;
}

export function GroundSchedule({
    turfName,
    date,
    today,
    groups,
    bookings,
    basePath,
    bookingDetailBasePath,
    turfOptions,
    selectedTurfId,
    highlightBookingId,
}: {
    turfName: string;
    date: string;
    today: string;
    groups: ScheduleGroundGroup[];
    bookings: ScheduleBooking[];
    basePath: string;
    bookingDetailBasePath: string;
    /** When given (admin), shows a turf picker. */
    turfOptions?: TurfOption[];
    selectedTurfId?: number;
    /** A just-created booking to point out (from ?created=ID). */
    highlightBookingId?: number;
}) {
    const earliestStart = bookings.reduce(
        (earliest, booking) => Math.min(earliest, Math.floor(toMinutes(booking.startTime) / SLOT_MINUTES)),
        DAY_START_SLOT,
    );
    const firstSlot = Math.max(0, earliestStart);
    const slots = Array.from({ length: DAY_END_SLOT - firstSlot }, (_, index) => firstSlot + index);

    const groundCount = groups.reduce((sum, group) => sum + group.grounds.length, 0);
    const clustersByGround = new Map<number, Cluster[]>();
    let bookedSlots = 0;
    for (const group of groups) {
        for (const ground of group.grounds) {
            const clusters = buildClusters(
                bookings.filter((booking) => booking.groundIds.includes(ground.id)),
                firstSlot,
            );
            clustersByGround.set(ground.id, clusters);
            bookedSlots += clusters.reduce((sum, cluster) => sum + cluster.endSlot - cluster.startSlot, 0);
        }
    }

    const turfParam = selectedTurfId !== undefined && turfOptions ? `&turf=${selectedTurfId}` : "";
    const dayHref = (target: string) => `${basePath}?date=${target}${turfParam}`;
    const highlightedBooking = bookings.find((booking) => booking.id === highlightBookingId);

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <AutoRefresh />
            <div className="mx-auto max-w-360 space-y-6">
                {highlightedBooking && (
                    <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
                        Booking created for <strong>{highlightedBooking.name}</strong>,{" "}
                        {formatTime(highlightedBooking.startTime)}–{formatTime(highlightedBooking.endTime)}. Its
                        grounds are now shown as occupied below.
                    </p>
                )}
                <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
                            Ground schedule
                        </p>
                        <h1 className="mt-2 text-3xl font-bold text-slate-900">{turfName}</h1>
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
                        <Link
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                            href={dayHref(shiftDate(date, -1))}
                        >
                            ← Previous day
                        </Link>
                        <Link
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                            href={dayHref(today)}
                        >
                            Today
                        </Link>
                        <Link
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                            href={dayHref(shiftDate(date, 1))}
                        >
                            Next day →
                        </Link>
                        <form action={basePath} className="flex flex-wrap items-end gap-2" method="get">
                            {turfOptions && (
                                <label className="text-sm font-medium text-slate-700">
                                    <span className="sr-only">Turf</span>
                                    {/* key: re-mount on navigation so the shown venue always matches the page */}
                                    <AutoSubmitSelect
                                        className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900"
                                        defaultValue={selectedTurfId}
                                        key={`turf-${selectedTurfId}`}
                                        name="turf"
                                    >
                                        {turfOptions.map((option) => (
                                            <option key={option.id} value={option.id}>
                                                {option.name ?? `Turf ${option.id}`}
                                            </option>
                                        ))}
                                    </AutoSubmitSelect>
                                </label>
                            )}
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

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
                    <span>
                        <strong className="text-slate-900">{bookings.length}</strong>{" "}
                        {bookings.length === 1 ? "booking" : "bookings"}
                    </span>
                    <span>
                        <strong className="text-slate-900">{formatHalfHours(bookedSlots)}</strong> of{" "}
                        {formatHalfHours(groundCount * slots.length)} ground-hours booked
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-sm border border-emerald-300 bg-emerald-100" /> Paid
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-sm border border-amber-300 bg-amber-100" /> Payment pending
                    </span>
                </div>

                {groups.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-slate-500">
                        This turf has no grounds yet.
                    </p>
                ) : (
                    groups.map((group) => (
                        <section
                            aria-label={group.label}
                            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                            key={group.label}
                        >
                            <h2 className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold uppercase tracking-wide text-slate-800">
                                {group.label}
                            </h2>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-max border-collapse text-sm">
                                    <thead>
                                        <tr>
                                            <th
                                                className="sticky left-0 z-10 w-28 border-b border-r border-slate-200 bg-white px-3 py-2 text-left font-semibold text-slate-600"
                                                scope="col"
                                            >
                                                Time
                                            </th>
                                            {group.grounds.map((ground) => (
                                                <th
                                                    className="min-w-36 border-b border-r border-slate-200 px-3 py-2 text-left font-semibold text-slate-900 last:border-r-0"
                                                    key={ground.id}
                                                    scope="col"
                                                >
                                                    {ground.name}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {slots.map((slot) => (
                                            <tr key={slot}>
                                                <th
                                                    className={`sticky left-0 z-10 whitespace-nowrap border-r border-t border-slate-200 bg-white px-3 py-1.5 text-left text-xs ${
                                                        slot % 2 === 0
                                                            ? "font-medium text-slate-600"
                                                            : "border-t-slate-100 font-normal text-slate-400"
                                                    }`}
                                                    scope="row"
                                                >
                                                    {formatSlot(slot)}–{formatSlot(slot + 1)}
                                                </th>
                                                {group.grounds.map((ground) => {
                                                    const clusters = clustersByGround.get(ground.id) ?? [];
                                                    const cluster = clusters.find(
                                                        (candidate) => slot >= candidate.startSlot && slot < candidate.endSlot,
                                                    );

                                                    if (!cluster) {
                                                        return (
                                                            <td
                                                                className={`h-8 border-r border-t border-r-slate-100 last:border-r-0 ${
                                                                    slot % 2 === 0 ? "border-t-slate-200" : "border-dashed border-t-slate-100"
                                                                }`}
                                                                key={ground.id}
                                                            />
                                                        );
                                                    }

                                                    if (cluster.startSlot !== slot) {
                                                        return null; // covered by the rowSpan cell above
                                                    }

                                                    return (
                                                        <td
                                                            className="border-r border-t border-r-slate-100 border-t-slate-200 p-1 align-top last:border-r-0"
                                                            key={ground.id}
                                                            rowSpan={cluster.endSlot - cluster.startSlot}
                                                        >
                                                            <div className="flex h-full flex-col gap-1">
                                                                {cluster.bookings.map((booking) => {
                                                                    const isPaid = booking.amountPaid >= booking.total;
                                                                    const isNew = booking.id === highlightBookingId;
                                                                    return (
                                                                        <Link
                                                                            className={`block h-full rounded-md border px-2 py-1.5 transition hover:shadow ${isNew ? "ring-2 ring-indigo-500 ring-offset-1 " : ""}${
                                                                                isPaid
                                                                                    ? "border-emerald-300 bg-emerald-50 hover:bg-emerald-100"
                                                                                    : "border-amber-300 bg-amber-50 hover:bg-amber-100"
                                                                            }`}
                                                                            href={`${bookingDetailBasePath}/${booking.id}`}
                                                                            key={booking.id}
                                                                        >
                                                                            <span className="block truncate font-semibold text-slate-900">
                                                                                {isNew && (
                                                                                    <span className="mr-1 rounded bg-indigo-600 px-1 py-px text-[10px] font-bold uppercase text-white">
                                                                                        New
                                                                                    </span>
                                                                                )}
                                                                                {booking.name}
                                                                            </span>
                                                                            <span className="block text-xs text-slate-600">
                                                                                {formatTime(booking.startTime)}–{formatTime(booking.endTime)}
                                                                            </span>
                                                                            <span
                                                                                className={`block text-xs font-medium ${
                                                                                    isPaid ? "text-emerald-700" : "text-amber-700"
                                                                                }`}
                                                                            >
                                                                                {isPaid
                                                                                    ? `Paid ${currency.format(booking.total)}`
                                                                                    : `${currency.format(booking.total - booking.amountPaid)} due`}
                                                                            </span>
                                                                            {booking.note && (
                                                                                <span
                                                                                    className="mt-0.5 line-clamp-2 block whitespace-normal break-words text-xs italic text-slate-600"
                                                                                    title={booking.note}
                                                                                >
                                                                                    Note: {booking.note}
                                                                                </span>
                                                                            )}
                                                                        </Link>
                                                                    );
                                                                })}
                                                            </div>
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    ))
                )}
            </div>
        </main>
    );
}
