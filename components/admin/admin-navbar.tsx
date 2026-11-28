"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const adminActions = [
    { href: "/admin/create-user", label: "Create user" },
    { href: "/admin/create-turf", label: "Create turf" },
    { href: "/admin/create-ground", label: "Create turf ground" },
];

export function AdminNavbar() {
    const router = useRouter();
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [error, setError] = useState("");

    async function handleLogout() {
        setIsLoggingOut(true);
        setError("");

        try {
            const response = await fetch("/api/auth/logout", {
                method: "POST",
                signal: AbortSignal.timeout(10_000),
            });

            if (!response.ok) {
                throw new Error("Could not log out. Please try again.");
            }

            router.replace("/");
            router.refresh();
        } catch (logoutError) {
            setError(
                logoutError instanceof DOMException && logoutError.name === "TimeoutError"
                    ? "Logging out took too long. Please try again."
                    : logoutError instanceof Error
                      ? logoutError.message
                      : "Could not log out. Please try again.",
            );
        } finally {
            setIsLoggingOut(false);
        }
    }

    return (
        <div>
            <nav
                aria-label="Admin actions"
                className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
                {adminActions.map((action) => (
                    <a
                        className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                        href={action.href}
                        key={action.href}
                    >
                        {action.label}
                    </a>
                ))}
                <button
                    className="rounded-lg bg-slate-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={isLoggingOut}
                    onClick={handleLogout}
                    type="button"
                >
                    {isLoggingOut ? "Logging out..." : "Log out"}
                </button>
            </nav>
            {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
        </div>
    );
}
