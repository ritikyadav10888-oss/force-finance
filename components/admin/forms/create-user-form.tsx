"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useRouter } from "next/navigation";

import { isRecord, postAdminForm } from "@/components/admin/forms/admin-form-utils";
import {
    createAdminUserValidator,
    type CreateUserFormInput,
    type CreateUserFormValues,
} from "@/validators/admin/create-user.validator";

type TurfOption = {
    id: number;
    name: string | null;
};

export function CreateUserForm({ turfs }: { turfs: TurfOption[] }) {
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const router = useRouter();
    const {
        handleSubmit,
        reset,
        control,
        setValue,
        formState: { isSubmitting },
    } = useForm<CreateUserFormInput, unknown, CreateUserFormValues>({
        resolver: zodResolver(createAdminUserValidator),
        defaultValues: { username: "", password: "", role: "STAFF", turfId: "" },
    });
    const selectedRole = useWatch({ control, name: "role" });

    async function onSubmit(values: CreateUserFormValues) {
        setError("");
        setMessage("");

        try {
            const result = await postAdminForm("/api/admin/users", values);

            if (!isRecord(result) || !isRecord(result.user) || typeof result.user.username !== "string") {
                throw new Error("The server returned an invalid user.");
            }

            reset();
            setMessage(`Created user ${result.user.username}.`);
            router.refresh();
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Could not create user.",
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

            <Controller
                name="username"
                control={control}
                render={({ field, fieldState: { error: fieldError } }) => (
                    <label className="block text-sm font-medium text-slate-700">
                        Username
                        <input
                            {...field}
                            autoComplete="username"
                            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                            maxLength={100}
                        />
                        {fieldError && <span className="mt-1 block text-sm text-red-700">{fieldError.message}</span>}
                    </label>
                )}
            />

            <Controller
                name="password"
                control={control}
                render={({ field, fieldState: { error: fieldError } }) => (
                    <label className="block text-sm font-medium text-slate-700">
                        Password
                        <input
                            {...field}
                            autoComplete="new-password"
                            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                            maxLength={72}
                            minLength={8}
                            type="password"
                        />
                        {fieldError && <span className="mt-1 block text-sm text-red-700">{fieldError.message}</span>}
                    </label>
                )}
            />

            <Controller
                name="role"
                control={control}
                render={({ field, fieldState: { error: fieldError } }) => (
                    <label className="block text-sm font-medium text-slate-700">
                        Role
                        <select
                            {...field}
                            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                            onChange={(event) => {
                                field.onChange(event);
                                if (event.target.value === "ACCOUNTANT") {
                                    setValue("turfId", "");
                                }
                            }}
                        >
                            <option value="STAFF">Staff</option>
                            <option value="ACCOUNTANT">Accountant</option>
                        </select>
                        {fieldError && <span className="mt-1 block text-sm text-red-700">{fieldError.message}</span>}
                    </label>
                )}
            />

            <Controller
                name="turfId"
                control={control}
                render={({ field, fieldState: { error: fieldError } }) => (
                    <label className="block text-sm font-medium text-slate-700">
                        Managed turf{selectedRole === "STAFF" ? " (required)" : ""}
                        <select
                            {...field}
                            value={field.value ?? ""}
                            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
                            aria-required={selectedRole === "STAFF"}
                            disabled={selectedRole !== "STAFF" || turfs.length === 0}
                        >
                            <option value="">
                                {turfs.length === 0 ? "No turfs available" : "Select a turf"}
                            </option>
                            {turfs.map((turf) => (
                                <option key={turf.id} value={String(turf.id)}>
                                    {turf.name ?? `Turf ${turf.id}`}
                                </option>
                            ))}
                        </select>
                        <span className="mt-1 block text-xs font-normal text-slate-500">
                            Required for staff accounts. Multiple staff can manage the same turf.
                        </span>
                        {fieldError && <span className="mt-1 block text-sm text-red-700">{fieldError.message}</span>}
                    </label>
                )}
            />

            <button
                className="rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                disabled={isSubmitting}
                type="submit"
            >
                {isSubmitting ? "Creating..." : "Create user"}
            </button>
        </form>
    );
}
