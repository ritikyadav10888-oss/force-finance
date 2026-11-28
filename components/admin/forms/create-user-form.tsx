"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";

import { isRecord, postAdminForm } from "@/components/admin/forms/admin-form-utils";
import {
    createUserValidator,
    type CreateUserFormValues,
} from "@/validators/admin/create-user.validator";

export function CreateUserForm() {
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const {
        handleSubmit,
        reset,
        control,
        formState: { isSubmitting },
    } = useForm<CreateUserFormValues>({
        resolver: zodResolver(createUserValidator),
        defaultValues: { username: "", password: "", role: "STAFF" },
    });

    async function onSubmit(values: CreateUserFormValues) {
        setError("");
        setMessage("");

        try {
            const result = await postAdminForm("/api/auth/register", values);

            if (!isRecord(result) || !isRecord(result.user) || typeof result.user.username !== "string") {
                throw new Error("The server returned an invalid user.");
            }

            reset();
            setMessage(`Created user ${result.user.username}.`);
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
                        >
                            <option value="STAFF">Staff</option>
                            <option value="ACCOUNTANT">Accountant</option>
                        </select>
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
