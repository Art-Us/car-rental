"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export function LogoutButton({
  className,
  iconOnly = false,
}: {
  className?: string;
  iconOnly?: boolean;
}) {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/logowanie");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      title="Wyloguj"
      aria-label="Wyloguj"
      className={
        className ||
        "inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
      }
    >
      <LogOut className="h-4 w-4" />
      {!iconOnly && "Wyloguj"}
    </button>
  );
}
