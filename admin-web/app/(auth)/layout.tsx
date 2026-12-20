import type { Metadata } from "next";
import "./auth.css";

export const metadata: Metadata = { title: "Sign in — Cyrene Residence" };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
