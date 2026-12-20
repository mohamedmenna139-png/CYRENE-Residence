"use client";

import Link from "next/link";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { useLocale } from "@/lib/i18n/LocaleProvider";

export default function ForgotPasswordPage() {
  const { locale } = useLocale();
  const ar = locale === "ar";

  return (
    <div className="auth">
      <div className="auth-photo" style={{ backgroundImage: "url('/images/coast-hd.jpg')" }} />
      <div className="auth-shade" />
      <div className="auth-tools">
        <LanguageSwitch />
      </div>
      <main className="auth-panel">
        <img src="/logo/cyrene-white.png" alt="Cyrene Residence, Ras Gamila" className="mb-12 w-44" />
        <h1>{ar ? "استعادة كلمة المرور" : "Password recovery"}</h1>
        <p className="mb-9 mt-3 text-white/85">
          {ar
            ? "الاستعادة من هنا غير متاحة حاليًا. تواصل مع مسؤول النظام لإعادة تعيين كلمة المرور."
            : "Recovery isn't available here yet. Contact your system administrator to reset your password."}
        </p>
        <Link className="btn-gold" href="/login">{ar ? "العودة لتسجيل الدخول" : "Back to sign in"}</Link>
      </main>
    </div>
  );
}
