"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import {
    getApiError,
    isRecord,
    postAdminForm,
} from "@/components/admin/forms/admin-form-utils";
import { icons } from "@/constants/icons";
import { TURFPLATFORMTYPE } from "@/db/model/constants";
import {
    type UpdateGroundFormInput,
    type UpdateGroundFormValues,
    updateGroundValidator,
} from "@/validators/admin/create-ground.validator";
import Image from "next/image";

type TurfOption = {
    id: number;
    name: string | null;
};

type GroundRecord = {
    id: number;
    name: string;
    turfId: number | null;
    platformType: (typeof TURFPLATFORMTYPE)[number];
};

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

export function CreateGroundForm() {
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [turfs, setTurfs] = useState<TurfOption[]>([]);
    const [grounds, setGrounds] = useState<GroundRecord[]>([]);
    const [isLoadingOptions, setIsLoadingOptions] = useState(true);
    const [editingGroundId, setEditingGroundId] = useState<number | null>(null);
    const [deletingGroundId, setDeletingGroundId] = useState<number | null>(null);
    const editingGround = grounds.find((ground) => ground.id === editingGroundId);
    const canKeepGroundUnassigned = editingGroundId !== null && editingGround?.turfId === null;
    const {
        register,
        handleSubmit,
        reset,
        clearErrors,
        setError: setFieldError,
        formState: { errors, isSubmitting },
    } = useForm<UpdateGroundFormInput, unknown, UpdateGroundFormValues>({
        resolver: zodResolver(updateGroundValidator),
        defaultValues: { name: "", turfId: "", platformType: "" },
    });

    useEffect(() => {
        const controller = new AbortController();

        async function loadOptions() {
            try {
                const response = await fetch("/api/admin/turfs", {
                    signal: controller.signal,
                });
                const result: unknown = await response.json();

                if (!response.ok) {
                    throw new Error(getApiError(result));
                }

                if (!isRecord(result) || !Array.isArray(result.turfs) || !Array.isArray(result.platforms)) {
                    throw new Error("The server returned invalid ground management data.");
                }

                const availableTurfs: TurfOption[] = [];

                for (const item of result.turfs) {
                    if (
                        !isRecord(item) ||
                        typeof item.id !== "number" ||
                        (typeof item.name !== "string" && item.name !== null)
                    ) {
                        throw new Error("The server returned an invalid turf list.");
                    }

                    availableTurfs.push({ id: item.id, name: item.name });
                }

                const loadedGrounds: GroundRecord[] = [];
                for (const item of result.platforms) {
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

                setTurfs(availableTurfs);
                setGrounds(loadedGrounds);
            } catch (loadError) {
                if (!controller.signal.aborted) {
                    setError(
                        loadError instanceof Error
                            ? loadError.message
                            : "Could not load ground management data.",
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoadingOptions(false);
                }
            }
        }

        void loadOptions();

        return () => controller.abort();
    }, []);

    async function onSubmit(values: UpdateGroundFormValues) {
        setError("");
        setMessage("");

        try {
            if (editingGroundId === null && values.turfId === null) {
                setFieldError("turfId", { type: "manual", message: "Select a turf." });
                return;
            }

            const result = editingGroundId === null
                ? await postAdminForm("/api/admin/platforms", {
                    name: values.name,
                    turfId: String(values.turfId),
                    platformType: values.platformType,
                })
                : await updateGround(editingGroundId, values);

            if (!isRecord(result) || !isRecord(result.platform) || typeof result.platform.id !== "number") {
                throw new Error("The server returned an invalid turf ground.");
            }

            const returnedGround = result.platform;
            if (
                typeof returnedGround.id !== "number" ||
                typeof returnedGround.name !== "string" ||
                (typeof returnedGround.turfId !== "number" && returnedGround.turfId !== null) ||
                !isTurfPlatformType(returnedGround.platformType)
            ) {
                throw new Error("The server returned an invalid turf ground.");
            }

            const savedGround: GroundRecord = {
                id: returnedGround.id,
                name: returnedGround.name,
                turfId: returnedGround.turfId,
                platformType: returnedGround.platformType,
            };
            const wasEditing = editingGroundId !== null;
            setGrounds((current) =>
                wasEditing
                    ? current.map((ground) => ground.id === savedGround.id ? savedGround : ground)
                    : [...current, savedGround],
            );
            reset();
            setEditingGroundId(null);
            const selectedTurf = turfs.find((turf) => turf.id === savedGround.turfId);
            setMessage(
                `Ground ${savedGround.name} ${wasEditing ? "updated" : "created"}${selectedTurf ? ` for ${selectedTurf.name ?? `Turf ${selectedTurf.id}`}` : ""}.`,
            );
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Could not save turf ground.",
            );
        }
    }

    function startEditing(ground: GroundRecord) {
        setError("");
        setMessage("");
        setEditingGroundId(ground.id);
        reset({
            name: ground.name,
            turfId: ground.turfId === null ? "" : String(ground.turfId),
            platformType: ground.platformType,
        });
    }

    function cancelEditing() {
        setEditingGroundId(null);
        reset({ name: "", turfId: "", platformType: "" });
    }

    async function deleteGround(ground: GroundRecord) {
        if (!window.confirm(`Delete ${ground.name}? Existing bookings will be kept with this ground link cleared.`)) {
            return;
        }

        setError("");
        setMessage("");
        setDeletingGroundId(ground.id);
        try {
            const response = await fetch(`/api/admin/platforms/${ground.id}`, { method: "DELETE" });
            const result: unknown = await response.json();
            if (!response.ok) throw new Error(getApiError(result));
            setGrounds((current) => current.filter((item) => item.id !== ground.id));
            if (editingGroundId === ground.id) cancelEditing();
            setMessage(`${ground.name} was deleted. Existing bookings were kept.`);
        } catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : "Could not delete ground.");
        } finally {
            setDeletingGroundId(null);
        }
    }

    return (
        <div className="space-y-6">
            <form
                className="space-y-5 rounded-2xl bg-white p-6 shadow-sm"
                onSubmit={handleSubmit(onSubmit)}
                noValidate
            >
                {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{message}</p>}
                {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>}

                <label className="block text-sm font-medium text-slate-700">
                    Turf
                    <select
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                        disabled={isLoadingOptions || (turfs.length === 0 && !canKeepGroundUnassigned)}
                        {...register("turfId", { onChange: () => clearErrors("turfId") })}
                    >
                        <option value="">
                            {isLoadingOptions
                                ? "Loading turfs..."
                                : editingGroundId === null
                                    ? "Select a turf"
                                    : "Unassigned"}
                        </option>
                        {turfs.map((turf) => (
                            <option key={turf.id} value={turf.id}>
                                {turf.name ?? `Turf ${turf.id}`}
                            </option>
                        ))}
                    </select>
                    {errors.turfId && <span className="mt-1 block text-sm text-red-700">{errors.turfId.message}</span>}
                    {!isLoadingOptions && turfs.length === 0 && !error && (
                        <span className="mt-1 block text-sm text-slate-500">Create a turf before adding a ground.</span>
                    )}
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    Ground name
                    <input
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                        maxLength={100}
                        {...register("name")}
                    />
                    {errors.name && <span className="mt-1 block text-sm text-red-700">{errors.name.message}</span>}
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    Ground type
                    <select
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                        {...register("platformType")}
                    >
                        <option value="">Select a ground type</option>
                        {TURFPLATFORMTYPE.map((type) => (
                            <option key={type} value={type}>{groundTypeLabels[type]}</option>
                        ))}
                    </select>
                    {errors.platformType && <span className="mt-1 block text-sm text-red-700">{errors.platformType.message}</span>}
                </label>

                <div className="flex flex-wrap gap-2">
                    <button
                        className="rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                        disabled={
                            isSubmitting ||
                            isLoadingOptions ||
                            (turfs.length === 0 && !canKeepGroundUnassigned)
                        }
                        type="submit"
                    >
                        {isSubmitting ? "Saving..." : editingGroundId === null ? "Create ground" : "Save changes"}
                    </button>
                    {editingGroundId !== null && (
                        <button
                            className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold text-slate-700 hover:bg-slate-50"
                            onClick={cancelEditing}
                            type="button"
                        >
                            Cancel edit
                        </button>
                    )}
                </div>
            </form>

            <section aria-labelledby="grounds-list-heading" className="rounded-2xl bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold text-slate-900" id="grounds-list-heading">All grounds</h2>
                    <span className="text-sm text-slate-500">{grounds.length} total</span>
                </div>
                {isLoadingOptions ? (
                    <p className="text-sm text-slate-500">Loading grounds...</p>
                ) : grounds.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
                        No grounds have been added yet.
                    </p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {grounds.map((ground) => {
                            const turfName = turfs.find((turf) => turf.id === ground.turfId)?.name;
                            return (
                                <li className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0" key={ground.id}>
                                    <div className="flex min-w-0 items-center gap-3">
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                                            <Image src={groundTypeIcons[ground.platformType]} alt="" className="h-7 w-7 object-contain" />
                                        </span>
                                        <div className="min-w-0">
                                            <p className="truncate font-semibold text-slate-900">{ground.name}</p>
                                            <p className="mt-1 truncate text-sm text-slate-500">
                                                {groundTypeLabels[ground.platformType]} · {turfName ?? "Unassigned"}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 gap-2">
                                        <button
                                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                            onClick={() => startEditing(ground)}
                                            type="button"
                                        >
                                            Edit
                                        </button>
                                        <button
                                            className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                                            disabled={deletingGroundId !== null}
                                            onClick={() => void deleteGround(ground)}
                                            type="button"
                                        >
                                            {deletingGroundId === ground.id ? "Deleting..." : "Delete"}
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}

async function updateGround(id: number, values: UpdateGroundFormValues): Promise<unknown> {
    const response = await fetch(`/api/admin/platforms/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
    });
    const result: unknown = await response.json();
    if (!response.ok) throw new Error(getApiError(result));
    return result;
}
