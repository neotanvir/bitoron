"use client";

import { useState, type ReactNode } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { ThemeProvider } from "@/components/theme/ThemeProvider";

interface AdminShellProps {
  children: ReactNode;
  unreadCount?: number;
}

/** Responsive admin frame: fixed sidebar on desktop, off-canvas on mobile. */
export default function AdminShell({ children, unreadCount }: AdminShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <ThemeProvider>
      <div className="min-h-screen bg-gray-50">
        <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <div className="lg:pl-64">
          <AdminTopbar onMenuClick={() => setSidebarOpen(true)} unreadCount={unreadCount} />
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>
      </div>
    </ThemeProvider>
  );
}
