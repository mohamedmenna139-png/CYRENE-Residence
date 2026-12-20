"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { IconEye, IconEyeOff } from "@/components/icons";
import { useLocale } from "@/lib/i18n/LocaleProvider";

type GlassInputProps = {
  id: string;
  name: string;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  icon: ReactNode;
  revealable?: boolean;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
};

export function GlassInput({ id, name, label, type = "text", autoComplete, icon, revealable = false, value, onChange }: GlassInputProps) {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const [revealed, setRevealed] = useState(false);
  const resolvedType = revealable ? (revealed ? "text" : "password") : type;

  return (
    <div className="auth-field">
      <label htmlFor={id} className="sr-only">{label}</label>
      <input id={id} required name={name} type={resolvedType} autoComplete={autoComplete} placeholder={label} value={value} onChange={onChange} />
      <span className="icon pointer-events-none">{icon}</span>
      {revealable && (
        <button
          type="button"
          className="reveal"
          onClick={() => setRevealed((v) => !v)}
          aria-label={revealed ? (ar ? "إخفاء كلمة المرور" : "Hide password") : ar ? "إظهار كلمة المرور" : "Show password"}
        >
          {revealed ? <IconEyeOff /> : <IconEye />}
        </button>
      )}
    </div>
  );
}
