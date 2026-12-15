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
/** Height of one half-hour row (h-11). */
const ROW_HEIGHT_PX = 44;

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

    const groundNames = new Map<number, string>();
    for (const group of groups) {
        for (const ground of group.grounds) groundNames.set(ground.id, ground.name ?? `Ground ${ground.id}`);
    }
    const clusterAt = (groundId: number, slot: number) =>
        (clustersByGround.get(groundId) ?? []).find((cluster) => slot >= cluster.startSlot && slot < cluster.endSlot);
    /** Same rows and same bookings: neighbouring grounds with equal keys are drawn as one wide block. */
    const clusterKey = (cluster: Cluster) =>
        `${cluster.startSlot}-${cluster.endSlot}-${cluster.bookings.map((booking) => booking.id).join(",")}`;

    // On today's schedule, mark the half-hour row that is happening right now (India time).
    let nowSlot: number | null = null;
    if (date === today) {
        const parts = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Kolkata",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
        }).formatToParts(new Date());
        const hour = Number(parts.find((part) => part.type === "hour")?.value);
        const minute = Number(parts.find((part) => part.type === "minute")?.value);
        const slot = Math.floor((hour * 60 + minute) / SLOT_MINUTES);
        nowSlot = slot >= firstSlot && slot < DAY_END_SLOT ? slot : null;
    }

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

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
                    <span>
                        <strong className="text-base text-slate-900">{bookings.length}</strong>{" "}
                        {bookings.length === 1 ? "booking" : "bookings"}
                    </span>
                    <span>
                        <strong className="text-base text-slate-900">{formatHalfHours(bookedSlots)}</strong> of{" "}
                        {formatHalfHours(groundCount * slots.length)} ground-hours booked
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-4 w-5 rounded-sm border-l-4 border-emerald-600 bg-emerald-100" /> Paid
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-4 w-5 rounded-sm border-l-4 border-amber-500 bg-amber-100" /> Payment
                        pending
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-4 w-5 rounded-sm border border-slate-300 bg-white" /> Free
                    </span>
                    {nowSlot !== null && (
                        <span className="flex items-center gap-1.5">
                            <span className="rounded bg-rose-600 px-1.5 py-px text-[10px] font-bold uppercase text-white">
                                Now
                            </span>
                            Current time
                        </span>
                    )}
                </div>

                {groups.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-slate-500">
                        This turf has no grounds yet.
                    </p>
                ) : (
                    groups.map((group) => (
                        <section
                            aria-label={group.label}
                            className="overflow-hidden rounded-2xl border-2 border-slate-300 bg-white shadow-md"
                            key={group.label}
                        >
                            <h2 className="flex items-center justify-between bg-slate-800 px-4 py-3 text-sm font-bold uppercase tracking-wide text-white">
                                <span>{group.label}</span>
                                <span className="text-xs font-medium normal-case tracking-normal text-slate-300">
                                    {group.grounds.length} {group.grounds.length === 1 ? "ground" : "grounds"}
                                </span>
                            </h2>
                            {/* Own scroll area so the ground names stay visible while scrolling down the day. */}
                            <div className="max-h-[80vh] overflow-auto">
                                <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
                                    <thead>
                                        <tr>
                                            <th
                                                className="sticky left-0 top-0 z-30 w-32 border-b-2 border-r-2 border-slate-300 bg-slate-200 px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-slate-700"
                                                scope="col"
                                            >
                                                Time
                                            </th>
                                            {group.grounds.map((ground) => {
                                                const bookedGroundSlots = (clustersByGround.get(ground.id) ?? []).reduce(
                                                    (sum, cluster) => sum + cluster.endSlot - cluster.startSlot,
                                                    0,
                                                );
                                                return (
                                                    <th
                                                        className="sticky top-0 z-20 min-w-40 border-b-2 border-r border-slate-300 bg-indigo-50 px-3 py-2.5 text-left last:border-r-0"
                                                        key={ground.id}
                                                        scope="col"
                                                    >
                                                        <span className="block text-sm font-bold text-indigo-950">{ground.name}</span>
                                                        <span className="block text-[11px] font-medium text-indigo-700">
                                                            {bookedGroundSlots === 0
                                                                ? "Free all day"
                                                                : `${formatHalfHours(bookedGroundSlots)} hrs booked`}
                                                        </span>
                                                    </th>
                                                );
                                            })}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {slots.map((slot) => {
                                            const isHourStart = slot % 2 === 0;
                                            const isShadedHour = Math.floor(slot / 2) % 2 === 1;
                                            const isNight = slot >= 48;
                                            const isNow = slot === nowSlot;
                                            const rowBg = isNow ? "bg-rose-50" : isShadedHour ? "bg-slate-50" : "bg-white";
                                            const rowBorder = isNow
                                                ? "border-t-2 border-t-rose-500"
                                                : isHourStart
                                                  ? "border-t-2 border-t-slate-300"
                                                  : "border-t border-dashed border-t-slate-200";

                                            return (
                                                <tr className={`group ${rowBg}`} key={slot}>
                                                    <th
                                                        className={`sticky left-0 z-10 h-11 whitespace-nowrap border-r-2 border-r-slate-300 px-3 py-1 text-left ${rowBorder} ${
                                                            isNow
                                                                ? "bg-rose-100 text-rose-900"
                                                                : isNight
                                                                  ? "bg-indigo-50 text-indigo-900"
                                                                  : isShadedHour
                                                                    ? "bg-slate-100 text-slate-800"
                                                                    : "bg-white text-slate-800"
                                                        } ${isHourStart ? "text-sm font-bold" : "text-xs font-medium"} group-hover:bg-sky-100`}
                                                        scope="row"
                                                    >
                                                        <span className="flex items-center gap-1.5">
                                                            {formatSlot(slot)}–{formatSlot(slot + 1)}
                                                            {isNow && (
                                                                <span className="rounded bg-rose-600 px-1 py-px text-[10px] font-bold uppercase text-white">
                                                                    Now
                                                                </span>
                                                            )}
                                                            {isNight && isHourStart && !isNow && (
                                                                <span className="text-[10px] font-semibold uppercase text-indigo-500">
                                                                    Night
                                                                </span>
                                                            )}
                                                        </span>
                                                    </th>
                                                    {group.grounds.map((ground, groundIndex) => {
                                                        const cluster = clusterAt(ground.id, slot);

                                                        if (!cluster) {
                                                            return (
                                                                <td
                                                                    className={`h-11 border-r border-r-slate-200 last:border-r-0 group-hover:bg-sky-50 ${rowBorder}`}
                                                                    key={ground.id}
                                                                />
                                                            );
                                                        }

                                                        if (cluster.startSlot !== slot) {
                                                            return null; // covered by the rowSpan cell above
                                                        }

                                                        // One booking on neighbouring grounds: draw a single block across them.
                                                        const key = clusterKey(cluster);
                                                        const previous = groundIndex > 0 ? clusterAt(group.grounds[groundIndex - 1].id, slot) : undefined;
                                                        if (previous && clusterKey(previous) === key) {
                                                            return null; // part of the wide block to the left
                                                        }
                                                        let colSpan = 1;
                                                        while (groundIndex + colSpan < group.grounds.length) {
                                                            const next = clusterAt(group.grounds[groundIndex + colSpan].id, slot);
                                                            if (!next || clusterKey(next) !== key) break;
                                                            colSpan += 1;
                                                        }

                                                        // Each booking is drawn at its exact time and as tall as it lasts;
                                                        // bookings that overlap on this ground sit side by side.
                                                        const span = cluster.endSlot - cluster.startSlot;
                                                        const laneEnds: number[] = [];
                                                        const placed = cluster.bookings.map((booking) => {
                                                            const start = Math.max(cluster.startSlot, toMinutes(booking.startTime) / SLOT_MINUTES);
                                                            const end = Math.min(
                                                                cluster.endSlot,
                                                                Math.max(start + 0.5, toMinutes(booking.endTime) / SLOT_MINUTES),
                                                            );
                                                            let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start);
                                                            if (lane === -1) {
                                                                lane = laneEnds.length;
                                                                laneEnds.push(end);
                                                            } else {
                                                                laneEnds[lane] = end;
                                                            }
                                                            return { booking, start, end, lane };
                                                        });
                                                        const lanes = Math.max(1, laneEnds.length);

                                                        return (
                                                            <td
                                                                className={`h-px border-r border-r-slate-200 p-0 align-top last:border-r-0 ${rowBorder}`}
                                                                colSpan={colSpan}
                                                                key={ground.id}
                                                                rowSpan={span}
                                                            >
                                                                <div className="relative h-full" style={{ minHeight: `${span * ROW_HEIGHT_PX}px` }}>
                                                                    {placed.map(({ booking, start, end, lane }) => {
                                                                        const isPaid = booking.amountPaid >= booking.total;
                                                                        const isNew = booking.id === highlightBookingId;
                                                                        const length = end - start; // in half-hours
                                                                        const timeLabel = `${formatTime(booking.startTime)}–${formatTime(booking.endTime)}`;
                                                                        const amountLabel = isPaid
                                                                            ? `Paid ${currency.format(booking.total)}`
                                                                            : `${currency.format(booking.total - booking.amountPaid)} due`;
                                                                        const groundsLabel =
                                                                            booking.groundIds.length > 1
                                                                                ? `One booking · ${booking.groundIds.length} grounds: ${booking.groundIds
                                                                                      .map((id) => groundNames.get(id) ?? `Ground ${id}`)
                                                                                      .join(" + ")}`
                                                                                : "";
                                                                        return (
                                                                            <Link
                                                                                className={`absolute flex flex-col overflow-hidden rounded-md border border-l-4 px-2 py-1 shadow-sm transition hover:z-10 hover:shadow-md ${isNew ? "ring-2 ring-indigo-500 " : ""}${
                                                                                    isPaid
                                                                                        ? "border-emerald-300 border-l-emerald-600 bg-emerald-100 hover:bg-emerald-200"
                                                                                        : "border-amber-300 border-l-amber-500 bg-amber-100 hover:bg-amber-200"
                                                                                }`}
                                                                                href={`${bookingDetailBasePath}/${booking.id}`}
                                                                                key={booking.id}
                                                                                style={{
                                                                                    top: `calc(${((start - cluster.startSlot) / span) * 100}% + 2px)`,
                                                                                    height: `calc(${(length / span) * 100}% - 4px)`,
                                                                                    left: `calc(${(lane / lanes) * 100}% + 3px)`,
                                                                                    width: `calc(${100 / lanes}% - 6px)`,
                                                                                }}
                                                                                title={[booking.name, timeLabel, amountLabel, groundsLabel, booking.note ? `Note: ${booking.note}` : ""]
                                                                                    .filter(Boolean)
                                                                                    .join("\n")}
                                                                            >
                                                                                {length < 2 ? (
                                                                                    // Under an hour: one line, the colour shows paid / due.
                                                                                    <span className="truncate text-xs text-slate-800">
                                                                                        {isNew && (
                                                                                            <span className="mr-1 rounded bg-indigo-600 px-1 text-[10px] font-bold uppercase text-white">
                                                                                                New
                                                                                            </span>
                                                                                        )}
                                                                                        <strong className="text-slate-950">{booking.name}</strong> · {timeLabel}
                                                                                    </span>
                                                                                ) : (
                                                                                    <>
                                                                                        <span className="truncate text-sm font-bold text-slate-950">
                                                                                            {isNew && (
                                                                                                <span className="mr-1 rounded bg-indigo-600 px-1 py-px text-[10px] font-bold uppercase text-white">
                                                                                                    New
                                                                                                </span>
                                                                                            )}
                                                                                            {booking.name}
                                                                                        </span>
                                                                                        <span className="truncate text-xs font-medium text-slate-700">{timeLabel}</span>
                                                                                        <span
                                                                                            className={`mt-0.5 w-fit max-w-full truncate rounded px-1.5 py-px text-xs font-bold text-white ${
                                                                                                isPaid ? "bg-emerald-600" : "bg-amber-500"
                                                                                            }`}
                                                                                        >
                                                                                            {amountLabel}
                                                                                        </span>
                                                                                        {length >= 3 && groundsLabel && (
                                                                                            <span className="mt-0.5 line-clamp-2 text-xs font-semibold text-indigo-800">
                                                                                                {groundsLabel}
                                                                                            </span>
                                                                                        )}
                                                                                        {length >= 3 && booking.note && (
                                                                                            <span className="mt-0.5 line-clamp-2 break-words text-xs italic text-slate-700">
                                                                                                Note: {booking.note}
                                                                                            </span>
                                                                                        )}
                                                                                    </>
                                                                                )}
                                                                            </Link>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            );
                                        })}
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
