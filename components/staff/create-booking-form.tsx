"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
    createBookingValidator,
    type CreateBookingFormInput,
    type CreateBookingFormValues,
} from "@/validators/booking.validator";
import { getApiError, isRecord } from "@/components/admin/forms/admin-form-utils";
import { AVAILABLEPLATFORMS } from "@/db/model/constants";

type TurfOption = {
    id: number;
    name: string | null;
};

type GroundOption = {
    id: number;
    name: string;
    turfId: number | null;
};

const fieldClassName =
    "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export function CreateBookingForm() {
    const [turfs, setTurfs] = useState<TurfOption[]>([]);
    const [grounds, setGrounds] = useState<GroundOption[]>([]);
    const [isLoadingOptions, setIsLoadingOptions] = useState(true);
    const [message, setMessage] = useState("");
    const [requestError, setRequestError] = useState("");

    const {
        control,
        handleSubmit,
        reset,
        resetField,
        setValue,
        formState: { isSubmitting },
    } = useForm<CreateBookingFormInput, unknown, CreateBookingFormValues>({
        resolver: zodResolver(createBookingValidator),
        defaultValues: {
            turfId: "",
            turfPlatformIds: [],
            date: "",
            startTime: "",
            endTime: "",
            name: "",
            contactNumber: "",
            total: "",
            platform: "",
        },
    });

    const selectedTurfId = useWatch({ control, name: "turfId" });
    const totalPrice = useWatch({ control, name: "total" });
    const availableGrounds = grounds.filter(
        (ground) => ground.turfId === Number(selectedTurfId),
    );

    useEffect(() => {
        const controller = new AbortController();

        async function loadOptions() {
            try {
                const response = await fetch("/api/booking", {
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
                        (typeof item.turfId !== "number" && item.turfId !== null)
                    ) {
                        throw new Error("The server returned an invalid ground.");
                    }

                    loadedGrounds.push({
                        id: item.id,
                        name: item.name,
                        turfId: item.turfId,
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
    }, [setValue]);

    async function onSubmit(values: CreateBookingFormValues) {
        setRequestError("");
        setMessage("");

        try {
            const response = await fetch("/api/booking", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            });
            const result: unknown = await response.json();

            if (!response.ok) {
                throw new Error(getApiError(result));
            }

            if (!isRecord(result) || !isRecord(result.booking) || typeof result.booking.id !== "number") {
                throw new Error("The server returned an invalid booking.");
            }

            reset();
            setMessage("Booking created successfully.");
        } catch (error) {
            setRequestError(error instanceof Error ? error.message : "Could not create booking.");
        }
    }

    return (
        <form
            className="space-y-5 rounded-2xl bg-white p-6 shadow-sm"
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

            <div className="grid gap-5 sm:grid-cols-2">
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
                        <fieldset className="block text-sm font-medium text-slate-700">
                            <legend>Grounds</legend>
                            <div className={`${fieldClassName} space-y-3`}>
                                {!selectedTurfId ? (
                                    <p className="text-sm text-slate-500">Select a turf first</p>
                                ) : availableGrounds.length === 0 ? (
                                    <p className="text-sm text-slate-500">No grounds for this turf</p>
                                ) : (
                                    availableGrounds.map((ground) => (
                                        <label key={ground.id} className="flex items-center gap-2 font-normal">
                                            <input
                                                checked={field.value.includes(String(ground.id))}
                                                disabled={!selectedTurfId}
                                                onChange={(event) => {
                                                    const groundId = String(ground.id);
                                                    field.onChange(
                                                        event.target.checked
                                                            ? [...field.value, groundId]
                                                            : field.value.filter((id) => id !== groundId),
                                                    );
                                                }}
                                                type="checkbox"
                                                value={ground.id}
                                            />
                                            {ground.name}
                                        </label>
                                    ))
                                )}
                            </div>
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </fieldset>
                    )}
                />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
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
                            Contact number
                            <input {...field} autoComplete="tel" className={fieldClassName} maxLength={20} type="tel" placeholder="Enter Contact Number" />
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </label>
                    )}
                />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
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
                                        {platform === "GOUNDS"
                                            ? "Gounds"
                                            : platform.charAt(0) + platform.slice(1).toLowerCase()}
                                    </option>
                                ))}
                            </select>
                            {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                        </label>
                    )}
                />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
                <Controller
                    name="startTime"
                    control={control}
                    render={({ field, fieldState: { error } }) => (
                        <label className="block text-sm font-medium text-slate-700">
                            Start time
                            <input {...field} className={fieldClassName} type="time" />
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
                            <input {...field} className={fieldClassName} type="time" />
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
                        Total price (₹)
                        <input {...field} className={fieldClassName} min="0" max="1000000" step="1" type="number" />
                        {error && <span className="mt-1 block text-sm text-red-700">{error.message}</span>}
                    </label>
                )}
            />

            <section
                aria-live="polite"
                className="flex items-center justify-between rounded-xl bg-indigo-50 px-4 py-4"
            >
                <div>
                    <h2 className="font-semibold text-slate-900">Total price</h2>
                    <p className="mt-1 text-sm text-slate-600">Enter the total booking price</p>
                </div>
                <p className="text-xl font-bold text-indigo-700">
                    ₹{Number(totalPrice || 0).toLocaleString("en-IN")}
                </p>
            </section>

            <button
                className="rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isSubmitting || isLoadingOptions || turfs.length === 0}
                type="submit"
            >
                {isSubmitting ? "Creating..." : "Create booking"}
            </button>
        </form>
    );
}
