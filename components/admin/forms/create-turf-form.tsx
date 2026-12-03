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
    createTurfValidator,
    type CreateTurfFormInput,
    type CreateTurfFormValues,
} from "@/validators/admin/create-turf.validator";

type TurfRecord = {
    id: number;
    name: string | null;
    address: string | null;
};

export function CreateTurfForm() {
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [turfs, setTurfs] = useState<TurfRecord[]>([]);
    const [isLoadingTurfs, setIsLoadingTurfs] = useState(true);
    const [editingTurfId, setEditingTurfId] = useState<number | null>(null);
    const [deletingTurfId, setDeletingTurfId] = useState<number | null>(null);
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<CreateTurfFormInput, unknown, CreateTurfFormValues>({
        resolver: zodResolver(createTurfValidator),
        defaultValues: { name: "", address: "" },
    });

    useEffect(() => {
        const controller = new AbortController();

        async function loadTurfs() {
            try {
                const response = await fetch("/api/admin/turfs", { signal: controller.signal });
                const result: unknown = await response.json();
                if (!response.ok) throw new Error(getApiError(result));
                if (!isRecord(result) || !Array.isArray(result.turfs)) {
                    throw new Error("The server returned an invalid turf list.");
                }

                const loaded: TurfRecord[] = [];
                for (const item of result.turfs) {
                    if (
                        !isRecord(item) ||
                        typeof item.id !== "number" ||
                        (typeof item.name !== "string" && item.name !== null) ||
                        (typeof item.address !== "string" && item.address !== null)
                    ) {
                        throw new Error("The server returned an invalid turf.");
                    }
                    loaded.push({ id: item.id, name: item.name, address: item.address });
                }
                setTurfs(loaded);
            } catch (loadError) {
                if (!controller.signal.aborted) {
                    setError(loadError instanceof Error ? loadError.message : "Could not load turfs.");
                }
            } finally {
                if (!controller.signal.aborted) setIsLoadingTurfs(false);
            }
        }

        void loadTurfs();
        return () => controller.abort();
    }, []);

    async function onSubmit(values: CreateTurfFormValues) {
        setError("");
        setMessage("");

        try {
            const result = editingTurfId === null
                ? await postAdminForm("/api/admin/turfs", values)
                : await updateTurf(editingTurfId, values);

            if (!isRecord(result) || !isRecord(result.turf) || typeof result.turf.id !== "number") {
                throw new Error("The server returned an invalid turf.");
            }
            if (
                (typeof result.turf.name !== "string" && result.turf.name !== null) ||
                (typeof result.turf.address !== "string" && result.turf.address !== null)
            ) {
                throw new Error("The server returned an invalid turf.");
            }

            const updatedTurf: TurfRecord = {
                id: result.turf.id,
                name: result.turf.name,
                address: result.turf.address,
            };
            const wasEditing = editingTurfId !== null;
            setTurfs((current) =>
                wasEditing
                    ? current.map((turf) => turf.id === updatedTurf.id ? updatedTurf : turf)
                    : [...current, updatedTurf],
            );
            reset();
            setEditingTurfId(null);
            setMessage(`Turf ${String(updatedTurf.name ?? "")} ${wasEditing ? "updated" : "created"}.`);
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Could not save turf.",
            );
        }
    }

    function startEditing(turf: TurfRecord) {
        setError("");
        setMessage("");
        setEditingTurfId(turf.id);
        reset({ name: turf.name ?? "", address: turf.address ?? "" });
    }

    function cancelEditing() {
        setEditingTurfId(null);
        reset({ name: "", address: "" });
    }

    async function deleteTurf(turf: TurfRecord) {
        const name = turf.name ?? `Turf ${turf.id}`;
        if (!window.confirm(`Delete ${name} and all of its grounds? Existing bookings will be kept with their turf and ground links cleared.`)) {
            return;
        }

        setError("");
        setMessage("");
        setDeletingTurfId(turf.id);
        try {
            const response = await fetch(`/api/admin/turfs/${turf.id}`, { method: "DELETE" });
            const result: unknown = await response.json();
            if (!response.ok) throw new Error(getApiError(result));
            setTurfs((current) => current.filter((item) => item.id !== turf.id));
            if (editingTurfId === turf.id) cancelEditing();
            setMessage(`${name} and its grounds were deleted. Existing bookings were kept.`);
        } catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : "Could not delete turf.");
        } finally {
            setDeletingTurfId(null);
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
                    Turf name
                    <input
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                        maxLength={100}
                        {...register("name")}
                    />
                    {errors.name && <span className="mt-1 block text-sm text-red-700">{errors.name.message}</span>}
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    Address
                    <input
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                        maxLength={250}
                        {...register("address")}
                    />
                    {errors.address && <span className="mt-1 block text-sm text-red-700">{errors.address.message}</span>}
                </label>

                <div className="flex flex-wrap gap-2">
                    <button
                        className="rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                        disabled={isSubmitting}
                        type="submit"
                    >
                        {isSubmitting ? "Saving..." : editingTurfId === null ? "Create turf" : "Save changes"}
                    </button>
                    {editingTurfId !== null && (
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

            <section aria-labelledby="turfs-list-heading" className="rounded-2xl bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold text-slate-900" id="turfs-list-heading">All turfs</h2>
                    <span className="text-sm text-slate-500">{turfs.length} total</span>
                </div>
                {isLoadingTurfs ? (
                    <p className="text-sm text-slate-500">Loading turfs...</p>
                ) : turfs.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
                        No turfs have been added yet.
                    </p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {turfs.map((turf) => (
                            <li className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0" key={turf.id}>
                                <div className="min-w-0">
                                    <p className="truncate font-semibold text-slate-900">{turf.name ?? `Turf ${turf.id}`}</p>
                                    <p className="mt-1 truncate text-sm text-slate-500">{turf.address || "No address provided"}</p>
                                </div>
                                <div className="flex shrink-0 gap-2">
                                    <button
                                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                        onClick={() => startEditing(turf)}
                                        type="button"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                                        disabled={deletingTurfId !== null}
                                        onClick={() => void deleteTurf(turf)}
                                        type="button"
                                    >
                                        {deletingTurfId === turf.id ? "Deleting..." : "Delete"}
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}

async function updateTurf(id: number, values: CreateTurfFormValues): Promise<unknown> {
    const response = await fetch(`/api/admin/turfs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
    });
    const result: unknown = await response.json();
    if (!response.ok) throw new Error(getApiError(result));
    return result;
}
