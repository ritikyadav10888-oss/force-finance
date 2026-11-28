"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { isRecord, postAdminForm } from "@/components/admin/forms/admin-form-utils";
import {
    createTurfValidator,
    type CreateTurfFormInput,
    type CreateTurfFormValues,
} from "@/validators/admin/create-turf.validator";

export function CreateTurfForm() {
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<CreateTurfFormInput, unknown, CreateTurfFormValues>({
        resolver: zodResolver(createTurfValidator),
        defaultValues: { name: "", address: "" },
    });

    async function onSubmit(values: CreateTurfFormValues) {
        setError("");
        setMessage("");

        try {
            const result = await postAdminForm("/api/admin/turfs", values);

            if (!isRecord(result) || !isRecord(result.turf) || typeof result.turf.id !== "number") {
                throw new Error("The server returned an invalid turf.");
            }

            reset();
            setMessage(`Turf ${String(result.turf.name ?? "")} created.`);
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Could not create turf.",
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

            <button
                className="rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                disabled={isSubmitting}
                type="submit"
            >
                {isSubmitting ? "Creating..." : "Create turf"}
            </button>
        </form>
    );
}
