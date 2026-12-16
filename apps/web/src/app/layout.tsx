import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

import { AuthProvider } from "@/context/auth-context";
import { OrganizationProvider } from "@/context/organization-context";

export const metadata: Metadata = {
  title: "WorkSphere | Project Management",
  description:
    "WorkSphere is a multi-tenant project management and workflow automation platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <OrganizationProvider>
            {children}
          </OrganizationProvider>
        </AuthProvider>
      </body>
    </html>
  );
}