"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import {
    getApiError,
    isRecord,
    postAdminForm,
} from "@/components/admin/forms/admin-form-utils";
import {
    createGroundValidator,
    type CreateGroundFormInput,
    type CreateGroundFormValues,
} from "@/validators/admin/create-ground.validator";

type TurfOption = {
    id: number;
    name: string | null;
};

export function CreateGroundForm() {
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [turfs, setTurfs] = useState<TurfOption[]>([]);
    const [isLoadingTurfs, setIsLoadingTurfs] = useState(true);
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<CreateGroundFormInput, unknown, CreateGroundFormValues>({
        resolver: zodResolver(createGroundValidator),
        defaultValues: { name: "", turfId: "" },
    });

    useEffect(() => {
        const controller = new AbortController();

        async function loadTurfs() {
            try {
                const response = await fetch("/api/admin/turfs", {
                    signal: controller.signal,
                });
                const result: unknown = await response.json();

                if (!response.ok) {
                    throw new Error(getApiError(result));
                }

                if (!isRecord(result) || !Array.isArray(result.turfs)) {
                    throw new Error("The server returned an invalid turf list.");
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

                setTurfs(availableTurfs);
            } catch (loadError) {
                if (!controller.signal.aborted) {
                    setError(
                        loadError instanceof Error
                            ? loadError.message
                            : "Could not load turfs.",
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoadingTurfs(false);
                }
            }
        }

        void loadTurfs();

        return () => controller.abort();
    }, []);

    async function onSubmit(values: CreateGroundFormValues) {
        setError("");
        setMessage("");

        try {
            const result = await postAdminForm("/api/admin/platforms", {
                name: values.name,
                turfId: String(values.turfId),
            });

            if (!isRecord(result) || !isRecord(result.platform) || typeof result.platform.id !== "number") {
                throw new Error("The server returned an invalid turf ground.");
            }

            reset();
            const selectedTurf = turfs.find((turf) => turf.id === values.turfId);
            setMessage(
                `Ground ${String(result.platform.name ?? "")} created${selectedTurf ? ` and assigned to ${selectedTurf.name ?? `Turf ${selectedTurf.id}`}` : ""}.`,
            );
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Could not create turf ground.",
            );
        }
    }

    return (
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
                    disabled={isLoadingTurfs || turfs.length === 0}
                    {...register("turfId")}
                >
                    <option value="">
                        {isLoadingTurfs ? "Loading turfs..." : "Select a turf"}
                    </option>
                    {turfs.map((turf) => (
                        <option key={turf.id} value={turf.id}>
                            {turf.name ?? `Turf ${turf.id}`}
                        </option>
                    ))}
                </select>
                {errors.turfId && <span className="mt-1 block text-sm text-red-700">{errors.turfId.message}</span>}
                {!isLoadingTurfs && turfs.length === 0 && !error && (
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

            <button
                className="rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                disabled={isSubmitting || isLoadingTurfs || turfs.length === 0}
                type="submit"
            >
                {isSubmitting ? "Creating..." : "Create ground"}
            </button>
        </form>
    );
}
