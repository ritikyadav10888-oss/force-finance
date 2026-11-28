import type { ReactNode } from "react";

import { RoleProtectedLayout } from "@/components/auth/role-protected-layout";

export default function StaffLayout({ children }: { children: ReactNode }) {
    return <RoleProtectedLayout role="STAFF">{children}</RoleProtectedLayout>;
}
