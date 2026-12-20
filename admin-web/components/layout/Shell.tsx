"use client";
import { useCallback, useState } from "react";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

export function Shell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="app">
      <Sidebar open={open} onClose={close} />
      <div className="app-main">
        <TopBar onMenu={() => setOpen(true)} />
        <main className="page" id="main">{children}</main>
      </div>
    </div>
  );
}
