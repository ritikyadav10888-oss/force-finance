import type { ReactNode } from "react";

import { RoleProtectedLayout } from "@/components/auth/role-protected-layout";

export default function AccountantLayout({ children }: { children: ReactNode }) {
    return <RoleProtectedLayout role="ACCOUNTANT">{children}</RoleProtectedLayout>;
}
