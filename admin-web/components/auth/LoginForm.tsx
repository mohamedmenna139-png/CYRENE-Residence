"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { GlassInput } from "@/components/auth/GlassInput";
import { IconUser, IconLock } from "@/components/icons";
import { useLocale } from "@/lib/i18n/LocaleProvider";

type Labels = {
  welcome: string;
  subtitle: string;
  email: string;
  password: string;
  remember: string;
  forgot: string;
  signIn: string;
};

export function LoginForm({ labels }: { labels: Labels }) {
  const router = useRouter();
  const { locale } = useLocale();
  const t = (a: string, b: string) => (locale === "ar" ? a : b);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPending(true);

    try {
      const loginRes = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email:email.trim(), password }),
      });

      if (!loginRes.ok) {
        setError(loginRes.status === 401 ? t("البريد الإلكتروني أو كلمة المرور غير صحيحة.", "Incorrect email or password.") : t(`خطأ في الخادم (${loginRes.status}). حاول مرة أخرى.`, `Server error (${loginRes.status}). Please try again.`));
        return;
      }

      const { token } = (await loginRes.json()) as { token: string };

      const sessionRes = await fetch("/auth-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      if (!sessionRes.ok) {
        setError(t("تم التحقق من بياناتك لكن تعذر بدء الجلسة. حاول مرة أخرى.", "Signed in, but couldn't start the session. Try again."));
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(t("تعذر الوصول إلى الخادم. تأكد أنه يعمل ثم حاول مرة أخرى.", "Can't reach the server. Check that it is running, then try again."));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <h1>{labels.welcome}</h1>
      <p className="mt-1 text-white/80">{labels.subtitle}</p>

      <form onSubmit={onSubmit} className="auth-form mt-6 flex flex-col">
        <GlassInput id="email" name="email" type="email" autoComplete="email" label={labels.email} icon={<IconUser />} value={email} onChange={(e) => setEmail(e.target.value)} />
        <GlassInput id="password" name="password" autoComplete="current-password" label={labels.password} icon={<IconLock />} revealable value={password} onChange={(e) => setPassword(e.target.value)} />

        {error && <p role="alert" className="rounded-xl border border-[#ff8abc]/60 bg-[#8d1150]/50 px-4 py-3 text-sm">{error}</p>}

        <Link href="/forgot-password" className="auth-forgot self-start py-2 text-sm text-white/85 underline-offset-4 hover:underline">
          {labels.forgot}
        </Link>
        <button type="submit" disabled={pending} className="btn-gold mt-2">
          {pending ? t("جاري الدخول…", "Signing in…") : labels.signIn}
          {!pending && (locale === "ar" ? <ArrowLeft size={14} aria-hidden /> : <ArrowRight size={14} aria-hidden />)}
        </button>
      </form>
    </>
  );
}
