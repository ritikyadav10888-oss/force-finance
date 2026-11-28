import type { ReactNode } from "react";

import { AdminNavbar } from "@/components/admin/admin-navbar";

type AdminFormPageProps = {
    title: string;
    description: string;
    children: ReactNode;
};

export function AdminFormPage({ title, description, children }: AdminFormPageProps) {
    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-3xl space-y-8">
                <AdminNavbar />
                <header>
                    <a className="text-sm font-medium text-indigo-600 hover:text-indigo-700" href="/admin">
                        ← Admin dashboard
                    </a>
                    <p className="mt-6 text-sm font-semibold uppercase tracking-widest text-indigo-600">
                        Administration
                    </p>
                    <h1 className="mt-2 text-3xl font-bold text-slate-900">{title}</h1>
                    <p className="mt-2 text-slate-600">{description}</p>
                </header>
                {children}
            </div>
        </main>
    );
}
