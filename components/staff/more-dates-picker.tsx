"use client";

import { useState } from "react";

import { formatBookingDate } from "@/lib/bookings/time-format";
import { MAX_EXTRA_BOOKING_DATES } from "@/validators/booking.validator";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function addDays(date: string, days: number): string {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * Extra dates for the same booking (same customer, time and grounds): add single
 * dates, or repeat the main date every week / every day. One booking is made per date.
 */
export function MoreDatesPicker({
    mainDate,
    dates,
    onChange,
}: {
    mainDate: string;
    dates: string[];
    onChange: (dates: string[]) => void;
}) {
    const [pickedDate, setPickedDate] = useState("");
    const [repeatEvery, setRepeatEvery] = useState<"week" | "day">("week");
    const [repeatCount, setRepeatCount] = useState(3);
    const [hint, setHint] = useState("");
    const hasMainDate = DATE_PATTERN.test(mainDate);

    function addDates(candidates: string[]) {
        const next = [...dates];
        let skipped = 0;
        for (const date of candidates) {
            if (!DATE_PATTERN.test(date) || date === mainDate || next.includes(date)) {
                skipped += 1;
                continue;
            }
            if (next.length >= MAX_EXTRA_BOOKING_DATES) {
                setHint(`You can add up to ${MAX_EXTRA_BOOKING_DATES} extra dates at once.`);
                break;
            }
            next.push(date);
        }
        next.sort();
        onChange(next);
        if (skipped > 0 && next.length < MAX_EXTRA_BOOKING_DATES) {
            setHint(skipped === 1 ? "That date is already included." : "Dates already included were skipped.");
        }
    }

    return (
        <section className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">More dates (optional)</h2>
                <p className="text-xs text-slate-500">
                    Extra days on top of the date above — same customer, time and grounds, one booking per date
                </p>
            </div>

            <div className="mt-3 flex flex-wrap items-end gap-2">
                <label className="text-sm font-medium text-slate-700">
                    Add a date
                    <input
                        className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                        min={hasMainDate ? mainDate : undefined}
                        onChange={(event) => {
                            setHint("");
                            setPickedDate(event.target.value);
                        }}
                        type="date"
                        value={pickedDate}
                    />
                </label>
                <button
                    className="rounded-lg border border-indigo-300 bg-white px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                    disabled={!hasMainDate || !DATE_PATTERN.test(pickedDate)}
                    title={hasMainDate ? undefined : "Pick the booking date first"}
                    onClick={() => {
                        addDates([pickedDate]);
                        setPickedDate("");
                    }}
                    type="button"
                >
                    + Add date
                </button>

                <span className="mx-1 hidden self-center text-sm text-slate-400 sm:inline">or</span>

                <label className="text-sm font-medium text-slate-700">
                    Repeat
                    <span className="mt-1 flex items-center gap-2">
                        <select
                            className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-slate-900"
                            onChange={(event) => setRepeatEvery(event.target.value === "day" ? "day" : "week")}
                            value={repeatEvery}
                        >
                            <option value="week">every week</option>
                            <option value="day">every day</option>
                        </select>
                        <span className="text-slate-500">for</span>
                        <input
                            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-2 text-slate-900"
                            max={MAX_EXTRA_BOOKING_DATES}
                            min={1}
                            onChange={(event) => setRepeatCount(Math.max(1, Number(event.target.value) || 1))}
                            type="number"
                            value={repeatCount}
                        />
                        <span className="text-slate-500">more {repeatEvery === "week" ? "weeks" : "days"}</span>
                    </span>
                </label>
                <button
                    className="rounded-lg border border-indigo-300 bg-white px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                    disabled={!hasMainDate}
                    onClick={() =>
                        addDates(
                            Array.from({ length: Math.min(repeatCount, MAX_EXTRA_BOOKING_DATES) }, (_, index) =>
                                addDays(mainDate, (index + 1) * (repeatEvery === "week" ? 7 : 1)),
                            ),
                        )
                    }
                    title={hasMainDate ? undefined : "Pick the booking date first"}
                    type="button"
                >
                    Add repeats
                </button>
            </div>

            {!hasMainDate && (
                <p className="mt-2 text-xs font-medium text-amber-700">Choose the booking date above first.</p>
            )}
            {hint && <p className="mt-2 text-xs text-amber-700">{hint}</p>}

            {dates.length > 0 && (
                <div className="mt-3">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            Bookings will be made on {dates.length + (hasMainDate ? 1 : 0)}{" "}
                            {dates.length + (hasMainDate ? 1 : 0) === 1 ? "date" : "dates"}
                        </p>
                        <button
                            className="text-xs font-semibold text-slate-600 hover:text-red-700"
                            onClick={() => onChange([])}
                            type="button"
                        >
                            Clear all
                        </button>
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-2">
                        {hasMainDate && (
                            <li className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-sm font-medium text-emerald-900">
                                {formatBookingDate(mainDate)}
                                <span className="rounded bg-emerald-600 px-1.5 py-px text-[10px] font-bold uppercase text-white">
                                    Main date
                                </span>
                            </li>
                        )}
                        {dates.map((date) => (
                            <li
                                className="flex items-center gap-1 rounded-full bg-indigo-50 py-1 pl-3 pr-1 text-sm text-indigo-800"
                                key={date}
                            >
                                {formatBookingDate(date)}
                                <button
                                    aria-label={`Remove ${formatBookingDate(date)}`}
                                    className="rounded-full px-1.5 text-indigo-500 hover:bg-indigo-100 hover:text-indigo-800"
                                    onClick={() => onChange(dates.filter((value) => value !== date))}
                                    type="button"
                                >
                                    ×
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}
