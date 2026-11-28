"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useState } from "react";

const Navbar = ({ children }: { children?: ReactNode }) => {
    const router = useRouter();
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [error, setError] = useState("");

    async function handleLogout() {
        setIsLoggingOut(true);
        setError("");

        try {
            const response = await fetch("/api/auth/logout", {
                method: "POST",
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
        <header className="border-b border-slate-200 bg-white shadow-sm">
            <nav
                aria-label="Main navigation"
                className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6"
            >
                <Link
                    aria-label="Finance home"
                    className="flex items-center gap-2 text-lg font-bold text-slate-900"
                    href="/"
                >
                    <svg
                        aria-hidden="true"
                        className="h-9 w-9 rounded-xl bg-indigo-600 p-2 text-white"
                        fill="none"
                        viewBox="0 0 24 24"
                    >
                        <path
                            d="M4 19V5m0 14h16M7 15l4-4 3 2 5-6"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                        />
                    </svg>
                    <span>Finance</span>
                </Link>
                    <button
                        aria-controls="role-navigation-actions"
                        aria-expanded={isMenuOpen}
                        aria-label={isMenuOpen ? "Close menu" : "Open menu"}
                        className="rounded-lg p-2 text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:hidden"
                        onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
                        type="button"
                    >
                        {isMenuOpen ? (
                            <svg aria-hidden="true" className="h-6 w-6" fill="none" viewBox="0 0 24 24">
                                <path
                                    d="m6 6 12 12M18 6 6 18"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeWidth="2"
                                />
                            </svg>
                        ) : (
                            <svg aria-hidden="true" className="h-6 w-6" fill="none" viewBox="0 0 24 24">
                                <path
                                    d="M4 7h16M4 12h16M4 17h16"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeWidth="2"
                                />
                            </svg>
                        )}
                    </button>
                    <aside
                        className={`${isMenuOpen ? "flex" : "hidden"} order-3 w-full flex-col items-stretch gap-2 border-t border-slate-100 pt-3 sm:order-none sm:flex sm:w-auto sm:flex-row sm:items-center sm:gap-3 sm:border-0 sm:pt-0`}
                        id="role-navigation-actions"
                    >
                        {children && (
                            <div className="flex flex-col items-stretch gap-1 sm:flex-row sm:items-center">
                                {children}
                            </div>
                        )}
                        <button
                            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                        disabled={isLoggingOut}
                        onClick={handleLogout}
                        type="button"
                    >
                        {isLoggingOut ? "Logging out..." : "Log out"}
                    </button>
                </aside>
            </nav>
            {error && (
                <p className="mx-auto max-w-7xl px-4 pb-3 text-sm text-red-700 sm:px-6" role="alert">
                    {error}
                </p>
            )}
        </header>
    );
};

export default Navbar;
