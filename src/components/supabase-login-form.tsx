"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { useT } from "@/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { Field, FormError } from "./forms/fields";
import { Spinner } from "./ui";

/** Email + password or magic-link sign-in through Supabase Auth. */
export function SupabaseLoginForm({ next }: { next: string }) {
  const t = useT();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function withPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setError(t("login.supabaseMissing"));
    startTransition(async () => {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) {
        setError(err.message);
        return;
      }
      router.replace(next);
      router.refresh();
    });
  }

  function magicLink() {
    setError(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setError(t("login.supabaseMissing"));
    if (!email) return setError(t("login.enterEmail"));
    startTransition(async () => {
      const { error: err } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: false },
      });
      if (err) setError(err.message);
      else setInfo(t("login.linkSent", { email }));
    });
  }

  return (
    <form onSubmit={withPassword} className="mt-5 space-y-4">
      <Field label={t("login.email")}>
        <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label={t("login.password")}>
        <input className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <FormError message={error} />
      {info ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-600/20">{info}</p> : null}
      <button type="submit" className="btn-primary w-full" disabled={pending || !password}>
        {pending ? <Spinner /> : null}
        {t("login.signIn")}
      </button>
      <button type="button" className="btn-secondary w-full" disabled={pending} onClick={magicLink}>
        {t("login.magicLink")}
      </button>
    </form>
  );
}
