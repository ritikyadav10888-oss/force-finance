"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import { MoreDatesPicker } from "@/components/staff/more-dates-picker";
import { formatBookingTime } from "@/lib/bookings/time-format";
import {
    BOOKING_NOTE_MAX_LENGTH,
    createBookingValidator,
    type CreateBookingFormInput,
    type CreateBookingFormValues,
} from "@/validators/booking.validator";
import { getApiError, isRecord } from "@/components/admin/forms/admin-form-utils";
import { AVAILABLEPLATFORMS, TURFPLATFORMTYPE } from "@/db/model/constants";
import { icons } from "@/constants/icons";
import Image from "next/image";
import { useRouter } from "next/navigation";

type TurfOption = {
    id: number;
    name: string | null;
};

type GroundOption = {
    id: number;
    name: string;
    turfId: number | null;
    platformType: (typeof TURFPLATFORMTYPE)[number];
};

type BusySlot = {
    turfPlatformId: number;
    startTime: string;
    endTime: string;
};

function isBusySlot(value: unknown): value is BusySlot {
    return (
        isRecord(value) &&
        typeof value.turfPlatformId === "number" &&
        typeof value.startTime === "string" &&
        typeof value.endTime === "string"
    );
}

const TIME_PATTERN = /^(([01]\d|2[0-5]):[0-5]\d|26:00)$/;

// Half-hour clock slots: start 6:00 am–1:30 am, end 6:30 am–2:00 am. Times after midnight stay
// on the booking date as "24:00".."26:00" (12am–2am the next morning).
const SLOT_MINUTES = 30;
const OPENING_MINUTES = 6 * 60;
const CLOSING_MINUTES = 26 * 60;
const toTimeValue = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
function formatClockLabel(minutes: number): string {
    const hour = Math.floor(minutes / 60) % 24;
    const suffix = hour < 12 ? "am" : "pm";
    const label = `${hour % 12 === 0 ? 12 : hour % 12}:${String(minutes % 60).padStart(2, "0")} ${suffix}`;
    if (minutes === 24 * 60) return `${label} (midnight)`;
    return minutes > 24 * 60 ? `${label} (next day)` : label;
}
function formatDuration(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest} min`;
    return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}
const START_TIMES = Array.from(
    { length: (CLOSING_MINUTES - OPENING_MINUTES) / SLOT_MINUTES },
    (_, index) => OPENING_MINUTES + index * SLOT_MINUTES,
);
const END_TIMES = START_TIMES.map((minutes) => minutes + SLOT_MINUTES);

function ClockIcon() {
    return (
        <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 mt-0.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            viewBox="0 0 24 24"
        >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
        </svg>
    );
}

function isTurfPlatformType(value: unknown): value is (typeof TURFPLATFORMTYPE)[number] {
    return typeof value === "string" && TURFPLATFORMTYPE.some((type) => type === value);
}

const groundTypeIcons = {
    PICKLEBALL: icons.pickelBallIcon,
    CRICKET: icons.cricketIcon,
    BATMINTON: icons.batmintonIcon,
    FOOTBALL: icons.footballIcon,
} satisfies Record<(typeof TURFPLATFORMTYPE)[number], typeof icons.cricketIcon>;

const groundTypeLabels = {
    PICKLEBALL: "Pickleball",
    CRICKET: "Cricket",
    BATMINTON: "Badminton",
    FOOTBALL: "Football",
} satisfies Record<(typeof TURFPLATFORMTYPE)[number], string>;

const fieldClassName =
    "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

/** Pre-filled values when the form edits an existing booking. */
export type EditableBooking = {
    id: number;
    turfId: number;
    groundIds: number[];
    date: string;
    startTime: string;
    endTime: string;
    name: string;
    contactNumber: string;
    /** Ground charges only; additional items are added on top by the server. */
    groundCharges: number;
    additionalTotal: number;
    platform: string;
    note: string | null;
};

export function CreateBookingForm({
    editBooking,
    detailBasePath = "/staff/booking",
}: {
    editBooking?: EditableBooking;
    /** Where to go after saving an edit: "/staff/booking" or "/admin/bookings". */
    detailBasePath?: string;
} = {}) {
    const isEditing = editBooking !== undefined;
    // Admins have no assigned turf, so the edited booking's turf is sent along.
    const turfQuery = editBooking ? `turfId=${editBooking.turfId}` : "";
    const router = useRouter();
    const [turfs, setTurfs] = useState<TurfOption[]>([]);
    const [grounds, setGrounds] = useState<GroundOption[]>([]);
    const [isLoadingOptions, setIsLoadingOptions] = useState(true);
    const [message, setMessage] = useState("");
    const [requestError, setRequestError] = useState("");
    // Creating only: extra dates for the same booking (one booking per date).
    const [extraDates, setExtraDates] = useState<string[]>([]);

    const {
        control,
        handleSubmit,
        resetField,
        setValue,
        formState: { isSubmitting },
    } = useForm<CreateBookingFormInput, unknown, CreateBookingFormValues>({
        resolver: zodResolver(createBookingValidator),
        defaultValues: editBooking
            ? {
                  turfId: String(editBooking.turfId),
                  turfPlatformIds: editBooking.groundIds.map(String),
                  date: editBooking.date,
                  startTime: editBooking.startTime,
                  endTime: editBooking.endTime,
                  name: editBooking.name,
                  contactNumber: editBooking.contactNumber,
                  total: String(editBooking.groundCharges),
                  platform: editBooking.platform,
                  note: editBooking.note ?? "",
              }
            : {
                  turfId: "",
                  turfPlatformIds: [],
                  date: "",
                  startTime: "",
                  endTime: "",
                  name: "",
                  contactNumber: "",
                  total: "",
                  platform: "",
                  note: "",
                  advanceAmount: "",
                  advanceMode: "UPI",
                  advanceDetails: "",
              },
    });

    const selectedTurfId = useWatch({ control, name: "turfId" });
    const totalPrice = useWatch({ control, name: "total" });
    const advanceAmount = useWatch({ control, name: "advanceAmount" });
    const selectedDate = useWatch({ control, name: "date" });
    const startTime = useWatch({ control, name: "startTime" });
    const endTime = useWatch({ control, name: "endTime" });
    const [busySlots, setBusySlots] = useState<{ date: string; slots: BusySlot[] }>({ date: "", slots: [] });
    const availableGrounds = grounds.filter(
        (ground) => ground.turfId === Number(selectedTurfId),
    );

    const hasValidTimeRange =
        TIME_PATTERN.test(startTime) && TIME_PATTERN.test(endTime) && startTime < endTime;
    const slotsForDate = busySlots.date === selectedDate ? busySlots.slots : [];

    // The booking that clashes with the chosen time on this ground, if any.
    function findClash(groundId: number): BusySlot | undefined {
        if (!hasValidTimeRange) {
            return undefined;
        }

        return slotsForDate.find(
            (slot) =>
                slot.turfPlatformId === groundId &&
                slot.startTime < endTime &&
                startTime < slot.endTime,
        );
    }

    const bookedCount = availableGrounds.filter((ground) => findClash(ground.id)).length;
    const editBookingId = editBooking?.id;
    const otherDates = isEditing ? [] : extraDates.filter((date) => date !== selectedDate);
    // The date picked above counts only once it is chosen; extra dates add one booking each.
    const bookingDateCount = (/^\d{4}-\d{2}-\d{2}$/.test(selectedDate ?? "") ? 1 : 0) + otherDates.length;

    useEffect(() => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
            return;
        }

        const controller = new AbortController();

        // When editing, the booking's own slots are not "busy" for itself.
        const excludeParam = editBookingId ? `&exclude=${editBookingId}` : "";
        const turfParam = turfQuery ? `&${turfQuery}` : "";
        fetch(`/api/booking?date=${encodeURIComponent(selectedDate)}${excludeParam}${turfParam}`, {
            signal: controller.signal,
        })
            .then((response) => response.json())
            .then((result: unknown) => {
                if (isRecord(result) && Array.isArray(result.busy)) {
                    setBusySlots({ date: selectedDate, slots: result.busy.filter(isBusySlot) });
                }
            })
            .catch(() => {
                // Availability is a convenience; the server still refuses double bookings.
            });

        return () => controller.abort();
    }, [selectedDate, editBookingId, turfQuery]);

    useEffect(() => {
        const controller = new AbortController();

        async function loadOptions() {
            try {
                const response = await fetch(turfQuery ? `/api/booking?${turfQuery}` : "/api/booking", {
                    signal: controller.signal,
                });
                const result: unknown = await response.json();

                if (!response.ok) {
                    throw new Error(getApiError(result));
                }

                if (!isRecord(result) || !Array.isArray(result.turfs) || !Array.isArray(result.grounds)) {
                    throw new Error("The server returned invalid booking options.");
                }

                const loadedTurfs: TurfOption[] = [];
                for (const item of result.turfs) {
                    if (
                        !isRecord(item) ||
                        typeof item.id !== "number" ||
                        (typeof item.name !== "string" && item.name !== null)
                    ) {
                        throw new Error("The server returned an invalid turf.");
                    }

                    loadedTurfs.push({ id: item.id, name: item.name });
                }

                const loadedGrounds: GroundOption[] = [];
                for (const item of result.grounds) {
                    if (
                        !isRecord(item) ||
                        typeof item.id !== "number" ||
                        typeof item.name !== "string" ||
                        (typeof item.turfId !== "number" && item.turfId !== null) ||
                        !isTurfPlatformType(item.platformType)
                    ) {
                        throw new Error("The server returned an invalid ground.");
                    }

                    loadedGrounds.push({
                        id: item.id,
                        name: item.name,
                        turfId: item.turfId,
                        platformType: item.platformType,
                    });
                }

                setTurfs(loadedTurfs);
                setGrounds(loadedGrounds);
                if (loadedTurfs.length === 1 && loadedTurfs[0]) {
                    setValue("turfId", String(loadedTurfs[0].id));
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    setRequestError(error instanceof Error ? error.message : "Could not load booking options.");
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoadingOptions(false);
                }
            }
        }

        void loadOptions();
        return () => controller.abort();
    }, [setValue, turfQuery]);

    async function onSubmit(values: CreateBookingFormValues) {
        setRequestError("");
        setMessage("");

        try {
            const response = await fetch(editBooking ? `/api/booking/${editBooking.id}` : "/api/booking", {
                method: editBooking ? "PUT" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(
                    editBooking
                        ? values
                        : { ...values, extraDates: extraDates.filter((date) => date !== values.date) },
                ),
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                throw new Error(getApiError(result));
            }

            if (editBooking) {
                setMessage("Booking updated. Opening the booking...");
                router.push(`${detailBasePath}/${editBooking.id}`);
                router.refresh();
                return;
            }

            if (!isRecord(result) || !isRecord(result.booking) || typeof result.booking.id !== "number") {
                throw new Error("The server returned an invalid booking.");
            }

            // Show the new booking on that day's schedule, where its grounds are now occupied.
            const createdCount = Array.isArray(result.bookings) ? result.bookings.length : 1;
            setMessage(
                createdCount > 1
                    ? `${createdCount} bookings created (one per date). Opening the first day's schedule...`
                    : "Booking created. Opening the schedule...",
            );
            router.push(`/staff/schedule?date=${values.date}&created=${result.booking.id}`);
        } catch (error) {
            setRequestError(
                error instanceof Error ? error.message : isEditing ? "Could not update booking." : "Could not create booking.",
            );
        }
    }

    return (
        <form
            className="space-y-4 rounded-2xl bg-white p-4 shadow-sm sm:space-y-5 sm:p-6"
            onSubmit={handleSubmit(onSubmit)}
            noValidate
        >
            {message && (
                <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
                    {message}
                </p>
            )}
            {requestError && (
                <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                    {requestError}
                </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
                <Controller
                    name="turfId"
                    control={control}
                    render={({ field, fieldState: { error } }) => (
                        <label className="block text-sm font-medium text-slate-700">
                            Turf
                            <select
                                {...field}
                                className={fieldClassName}
                                disabled={isLoadingOptions}
                                onChange={(event) => {
                                    field.onChange(event);
                                    resetField("turfPlatformIds");
                                }}
                            >
                                <option value="">{isLoadingOptions ? "Loading turfs..." : "Select a turf"}</option>
                                {turfs.map((turf) => (
                                    <option key={turf.id} value={turf.id}>
                                        {turf.name ?? `Turf ${turf.id}`}
                                    </option>
                                ))}
                            </select>
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </label>
                    )}
                />

                <Controller
                    name="turfPlatformIds"
                    control={control}
                    render={({ field, fieldState: { error } }) => (
                        <fieldset className="block min-w-0 text-sm font-medium text-slate-700">
                            <legend className="font-semibold">Choose grounds</legend>
                            <p className="mt-1 text-xs font-normal text-slate-500">
                                Select one or more grounds for this booking.
                                {!hasValidTimeRange && " Pick the date and time to see which grounds are free."}
                            </p>
                            <div className="mt-3">
                                {!selectedTurfId ? (
                                    <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm font-normal text-slate-500">
                                        Select a turf to see its available grounds.
                                    </p>
                                ) : availableGrounds.length === 0 ? (
                                    <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm font-normal text-slate-500">
                                        No grounds are available for this turf yet.
                                    </p>
                                ) : (
                                    <div className="flex flex-wrap gap-2">
                                        {availableGrounds.map((ground) => {
                                            const groundId = String(ground.id);
                                            const isSelected = field.value.includes(groundId);
                                            const clash = findClash(ground.id);

                                            return (
                                                <label
                                                    key={ground.id}
                                                    className={`group relative w-fit max-w-40 ${clash && !isSelected ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
                                                    title={clash ? `Already booked ${formatBookingTime(clash.startTime)}–${formatBookingTime(clash.endTime)}` : undefined}
                                                >
                                                    <input
                                                        checked={isSelected}
                                                        className="peer sr-only"
                                                        disabled={Boolean(clash) && !isSelected}
                                                        onChange={(event) => {
                                                            field.onChange(
                                                                event.target.checked
                                                                    ? [...field.value, groundId]
                                                                    : field.value.filter((id) => id !== groundId),
                                                            );
                                                        }}
                                                        type="checkbox"
                                                        value={ground.id}
                                                    />
                                                    <span className={`flex min-h-11 items-center gap-2 rounded-lg border p-1.5 pr-7 transition peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 peer-focus-visible:ring-offset-2 ${clash ? "border-red-300 bg-red-50" : "border-slate-200 bg-white group-hover:border-indigo-300 group-hover:bg-indigo-50/40 peer-checked:border-indigo-500 peer-checked:bg-indigo-50"}`}>
                                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100">
                                                            <Image
                                                                src={groundTypeIcons[ground.platformType]}
                                                                alt=""
                                                                className="h-5 w-5 object-contain"
                                                            />
                                                        </span>
                                                        <span className="min-w-0 flex-1">
                                                            <span className="block truncate text-xs font-semibold text-slate-900">
                                                                {ground.name}
                                                            </span>
                                                            {clash ? (
                                                                <span className="mt-0.5 block truncate text-[10px] font-medium text-red-700">
                                                                    Booked {formatBookingTime(clash.startTime)}–{formatBookingTime(clash.endTime)}
                                                                </span>
                                                            ) : (
                                                                <span className="mt-0.5 block truncate text-[10px] font-normal text-slate-500">
                                                                    {groundTypeLabels[ground.platformType]}
                                                                </span>
                                                            )}
                                                        </span>
                                                    </span>
                                                    <span
                                                        aria-hidden="true"
                                                        className="absolute right-1.5 top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-slate-300 text-transparent transition peer-checked:border-indigo-600 peer-checked:bg-indigo-600 peer-checked:text-white"
                                                    >
                                                        <svg
                                                            className="h-2 w-2"
                                                            fill="none"
                                                            viewBox="0 0 16 16"
                                                        >
                                                            <path
                                                                d="m3.5 8 3 3 6-6"
                                                                stroke="currentColor"
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                                strokeWidth="2"
                                                            />
                                                        </svg>
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                            {availableGrounds.length > 0 && selectedTurfId && (
                                <p aria-live="polite" className="mt-2 text-xs font-normal text-slate-500">
                                    {field.value.length} of {availableGrounds.length} selected
                                    {bookedCount > 0 && ` · ${bookedCount} already booked at this time`}
                                </p>
                            )}
                            {field.value.some((id) => findClash(Number(id))) && (
                                <span className="mt-1 block text-sm text-red-700">
                                    A selected ground is already booked at this time. Unselect it or change the time.
                                </span>
                            )}
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </fieldset>
                    )}
                />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
                <Controller
                    name="name"
                    control={control}
                    render={({ field, fieldState: { error } }) => (
                        <label className="block text-sm font-medium text-slate-700">
                            Customer name
                            <input {...field} autoComplete="name" className={fieldClassName} maxLength={100} placeholder="Enter Customer Name" />
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </label>
                    )}
                />
                <Controller
                    name="contactNumber"
                    control={control}
                    render={({ field, fieldState: { error } }) => (
                        <label className="block text-sm font-medium text-slate-700">
                            Contact number <span className="font-normal text-slate-500">(optional)</span>
                            <input {...field} autoComplete="tel" className={fieldClassName} maxLength={20} type="tel" placeholder="Enter Contact Number" />
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </label>
                    )}
                />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
                <Controller
                    name="date"
                    control={control}
                    render={({ field, fieldState: { error } }) => (
                        <label className="block text-sm font-medium text-slate-700">
                            Booking date
                            <input {...field} className={fieldClassName} type="date" />
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </label>
                    )}
                />
                <Controller
                    name="platform"
                    control={control}
                    render={({ field, fieldState: { error } }) => (
                        <label className="block text-sm font-medium text-slate-700">
                            Booking platform
                            <select {...field} className={fieldClassName}>
                                <option value="">Select a platform</option>
                                {AVAILABLEPLATFORMS.map((platform) => (
                                    <option key={platform} value={platform}>
                                        {platform === "GROUNDS"
                                            ? "Grounds"
                                            : platform.charAt(0) + platform.slice(1).toLowerCase()}
                                    </option>
                                ))}
                            </select>
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </label>
                    )}
                />
            </div>

            {!isEditing && (
                <MoreDatesPicker
                    dates={otherDates}
                    mainDate={selectedDate}
                    onChange={setExtraDates}
                />
            )}

            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
                <Controller
                    name="startTime"
                    control={control}
                    render={({ field, fieldState: { error } }) => (
                        <label className="block text-sm font-medium text-slate-700">
                            Start time
                            <span className="relative block">
                                <ClockIcon />
                                <select
                                    {...field}
                                    className={`${fieldClassName} pl-9`}
                                    onChange={(event) => {
                                        field.onChange(event);
                                        // Keep the end after the start: default to a one-hour slot.
                                        const start = event.target.value;
                                        if (start && (!endTime || endTime <= start)) {
                                            setValue(
                                                "endTime",
                                                toTimeValue(Math.min(CLOSING_MINUTES, toMinutes(start) + 60)),
                                                { shouldValidate: true },
                                            );
                                        }
                                    }}
                                >
                                    <option value="">Select start</option>
                                    {START_TIMES.map((minutes) => (
                                        <option key={minutes} value={toTimeValue(minutes)}>
                                            {formatClockLabel(minutes)}
                                        </option>
                                    ))}
                                </select>
                            </span>
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </label>
                    )}
                />
                <Controller
                    name="endTime"
                    control={control}
                    render={({ field, fieldState: { error } }) => (
                        <label className="block text-sm font-medium text-slate-700">
                            End time
                            <span className="relative block">
                                <ClockIcon />
                                <select {...field} className={`${fieldClassName} pl-9`}>
                                    <option value="">Select end</option>
                                    {END_TIMES.map((minutes) => (
                                        <option
                                            disabled={Boolean(startTime) && toTimeValue(minutes) <= startTime}
                                            key={minutes}
                                            value={toTimeValue(minutes)}
                                        >
                                            {formatClockLabel(minutes)}
                                        </option>
                                    ))}
                                </select>
                            </span>
                            {!error && TIME_PATTERN.test(startTime ?? "") && TIME_PATTERN.test(field.value ?? "") &&
                                field.value > (startTime ?? "") && (
                                    <span className="mt-1 block text-xs font-normal text-slate-500">
                                        Duration: {formatDuration(toMinutes(field.value) - toMinutes(startTime))}
                                    </span>
                                )}
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </label>
                    )}
                />
            </div>

            <Controller
                name="total"
                control={control}
                render={({ field, fieldState: { error } }) => (
                    <label className="block text-sm font-medium text-slate-700">
                        {isEditing ? "Ground price (₹)" : "Total price (₹)"}
                        <input {...field} className={fieldClassName} min="0" max="1000000" step="1" type="number" />
                        {editBooking && editBooking.additionalTotal > 0 && (
                            <span className="mt-1 block text-xs font-normal text-slate-500">
                                Additional items (₹{editBooking.additionalTotal.toLocaleString("en-IN")}) are added on
                                top of this.
                            </span>
                        )}
                        {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                    </label>
                )}
            />

            {!isEditing && (
                <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h2 className="text-sm font-semibold text-slate-900">
                            Advance received <span className="font-normal text-slate-500">(optional)</span>
                        </h2>
                        <p className="text-xs text-slate-500">
                            {bookingDateCount > 1
                                ? "Saved as a payment on the main date's booking"
                                : "Saved as the booking's first payment"}
                        </p>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                        <Controller
                            name="advanceAmount"
                            control={control}
                            render={({ field, fieldState: { error } }) => (
                                <label className="block text-sm font-medium text-slate-700">
                                    Amount (₹)
                                    <input
                                        {...field}
                                        value={field.value ?? ""}
                                        className={fieldClassName}
                                        min="0"
                                        max="1000000"
                                        placeholder="0"
                                        step="1"
                                        type="number"
                                    />
                                    {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                                </label>
                            )}
                        />
                        <Controller
                            name="advanceMode"
                            control={control}
                            render={({ field }) => (
                                <label className="block text-sm font-medium text-slate-700">
                                    Paid by
                                    <select {...field} value={field.value ?? "UPI"} className={fieldClassName}>
                                        <option value="UPI">UPI / G-pay / online</option>
                                        <option value="CASH">Cash</option>
                                    </select>
                                </label>
                            )}
                        />
                        <Controller
                            name="advanceDetails"
                            control={control}
                            render={({ field, fieldState: { error } }) => (
                                <label className="block text-sm font-medium text-slate-700">
                                    Details <span className="font-normal text-slate-500">(optional)</span>
                                    <input
                                        {...field}
                                        value={field.value ?? ""}
                                        className={fieldClassName}
                                        maxLength={200}
                                        placeholder="e.g. Paid to PK account, Playo"
                                        type="text"
                                    />
                                    {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                                </label>
                            )}
                        />
                    </div>
                    {Number(advanceAmount || 0) > 0 && (
                        <p className="mt-2 text-sm text-emerald-800">
                            Balance after advance: ₹
                            {Math.max(0, Number(totalPrice || 0) - Number(advanceAmount || 0)).toLocaleString("en-IN")}
                            {bookingDateCount > 1 ? " on the main date" : ""}
                        </p>
                    )}
                </section>
            )}

            <Controller
                name="note"
                control={control}
                render={({ field, fieldState: { error } }) => (
                    <label className="block text-sm font-medium text-slate-700">
                        Note <span className="font-normal text-slate-500">(optional)</span>
                        <textarea
                            {...field}
                            className={fieldClassName}
                            maxLength={BOOKING_NOTE_MAX_LENGTH}
                            placeholder="e.g. Advance via GPay, bring own bats, birthday team…"
                            rows={3}
                        />
                        {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                    </label>
                )}
            />

            <section
                aria-live="polite"
                className="flex items-center justify-between rounded-xl bg-indigo-50 px-4 py-4"
            >
                <div>
                    <h2 className="font-semibold text-slate-900">
                        {bookingDateCount > 1 ? `Total for ${bookingDateCount} dates` : "Total price"}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                        {editBooking && editBooking.additionalTotal > 0
                            ? "Ground price plus additional items"
                            : bookingDateCount > 1
                              ? `₹${Number(totalPrice || 0).toLocaleString("en-IN")} per date × ${bookingDateCount} dates`
                              : "Enter the total booking price"}
                    </p>
                </div>
                <p className="text-xl font-bold text-indigo-700">
                    ₹
                    {(
                        Number(totalPrice || 0) * Math.max(1, bookingDateCount) +
                        (editBooking?.additionalTotal ?? 0)
                    ).toLocaleString("en-IN")}
                </p>
            </section>

            <button
                className="rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isSubmitting || isLoadingOptions || turfs.length === 0}
                type="submit"
            >
                {isEditing
                    ? isSubmitting
                        ? "Saving..."
                        : "Save changes"
                    : isSubmitting
                      ? "Creating..."
                      : bookingDateCount > 1
                        ? `Create ${bookingDateCount} bookings`
                        : "Create booking"}
            </button>
        </form>
    );
}
