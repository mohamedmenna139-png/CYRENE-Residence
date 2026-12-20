"use client";

import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { useLocale } from "@/lib/i18n/LocaleProvider";

export default function LoginPage() {
  const { dict, locale } = useLocale();
  const ar = locale === "ar";
  const [motion, setMotion] = useState(true);
  const [splash, setSplash] = useState(true);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setMotion(!reduced);
    const timer = setTimeout(() => setSplash(false), reduced ? 0 : 1800);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="auth auth-login">
      <div className="auth-photo" style={{ backgroundImage: `url('/images/${motion ? "coast-hd-motion.webp" : "coast-hd.jpg"}')` }} />
      <div className="auth-shade" />

      <div className="auth-tools">
        <LanguageSwitch />
        <button onClick={() => setMotion(!motion)} aria-pressed={motion} aria-label={ar ? "حركة البحر" : "Ocean motion"}>
          {motion ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
        </button>
      </div>

      <main className="auth-panel">
        <LoginForm labels={dict.login} />
      </main>

      <div className="auth-brand">
        <img src="/logo/cyrene-white.png" alt="Cyrene Residence, Ras Gamila" />
        <p>{ar ? "حياة ساحلية راقية" : "Refined coastal living"}</p>
      </div>

      {splash && (
        <div className="lux-splash">
          <img src="/logo/cyrene-white.png" alt="" />
          <button onClick={() => setSplash(false)}>{ar ? "تخطي" : "Skip"}</button>
        </div>
      )}
    </div>
  );
}
