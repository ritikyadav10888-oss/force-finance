import { Suspense, type ReactNode } from "react";

import { AdminNavbar } from "@/components/admin/admin-navbar";
import { StaffNavbar } from "@/components/staff/staff-navbar";
import Navbar from "@/components/ui/Navbar";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import type { users } from "@/db/model/user.model";

type UserRole = typeof users.$inferSelect.role;

export function RoleProtectedLayout({
    role,
    children,
}: {
    role: UserRole;
    children: ReactNode;
}) {
    return (
        <Suspense fallback={<div className="p-6 text-sm text-slate-600">Checking access...</div>}>
            <ProtectedContent role={role}>{children}</ProtectedContent>
        </Suspense>
    );
}

async function ProtectedContent({
    role,
    children,
}: {
    role: UserRole;
    children: ReactNode;
}) {
    await getCurrentUserForRole(role);
    return (
        <>
            <Navbar>
                {role === "ADMIN" && <AdminNavbar />}
                {role === "STAFF" && <StaffNavbar />}
            </Navbar>
            {children}
        </>
    );
}
