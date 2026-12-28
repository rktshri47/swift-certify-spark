import { createContext, useContext, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, LoaderCircle, MailCheck, Smartphone } from "@/components/icons";
import { getStaffAccess, sendStaffOtp, verifyStaffOtp } from "@/lib/staff-auth.functions";
import type { Database } from "@/integrations/supabase/types";
import { FrameSkeleton } from "@/components/AppFrame";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

type StaffRole = Database["public"]["Enums"]["app_role"];
type StaffContextValue = { roles: StaffRole[] };
const StaffContext = createContext<StaffContextValue>({ roles: [] });

export function useStaffAccess() {
  return useContext(StaffContext);
}

export function StaffAccessGate({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  // Kept for a few minutes so moving between My account and the workspace does not ask again. Every staff action is still checked on the server.
  const q = useQuery({ queryKey: ["staff-access"], queryFn: () => getStaffAccess(), staleTime: 5 * 60_000, retry: 1, refetchOnWindowFocus: false });
  const [challengeId, setChallengeId] = useState("");
  // Only a "yes" is reused while a fresh answer loads; an old "no" may be out of date.
  const access = q.data?.verified || (challengeId && q.data) ? q.data : q.isFetching ? null : q.data ?? null;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown((c) => c - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  async function sendCode() {
    setBusy(true); setError(""); setNote("");
    try {
      const result = await sendStaffOtp();
      if (!result.ok) { setError(result.message); return; }
      setChallengeId(result.challengeId); setCode(""); setCooldown(30);
      setNote(result.smsSent ? "Code sent to your email and mobile number. It works for 10 minutes." : "Code sent to your email. It works for 10 minutes. We could not send it to your mobile right now.");
    } catch { setError("The code could not be sent. Check your connection and try again."); } finally { setBusy(false); }
  }

  async function verifyCode(entered = code) {
    if (!challengeId || entered.length !== 4 || busy) return;
    setBusy(true); setError("");
    try {
      const result = await verifyStaffOtp({ data: { challengeId, code: entered } });
      if (result.ok) qc.setQueryData(["staff-access"], await getStaffAccess());
      else { setError(result.message); setCode(""); }
    } catch { setError("The code could not be checked. Check your connection and try again."); } finally { setBusy(false); }
  }

  if (q.isError && !q.data && !q.isFetching) return <main className="grid min-h-screen place-items-center bg-muted/50 px-4"><section className="w-full max-w-md rounded-2xl border bg-card p-7 text-center shadow-xl"><h1 className="font-display text-2xl font-semibold">We could not open your workspace</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">Check your connection and try again.</p><Button className="mt-6" onClick={()=>void q.refetch()}>Try again</Button></section></main>;
  if (!access) return <FrameSkeleton label="Checking staff access"/>;
  if (!access.authorized) return <main className="grid min-h-screen place-items-center bg-muted/50 px-4"><section className="w-full max-w-md rounded-2xl border bg-card p-7 text-center shadow-xl"><ShieldCheck className="mx-auto size-12 text-destructive"/><h1 className="mt-5 font-display text-3xl font-semibold">Staff access required</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">Your account is signed in but has no active Utsara staff role. This area is for event organizers. Your registrations, entry passes and certificates are in My account.</p><Button asChild className="mt-6"><a href="/dashboard">Go to My account</a></Button></section></main>;
  if (!access.verified) return <main className="grid min-h-screen place-items-center bg-muted/50 px-4"><section className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-xl"><span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck/></span><h1 className="mt-5 font-display text-3xl font-semibold">Verify staff access</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">A 4-digit code will be sent to your registered email and mobile number.</p><div className="mt-5 grid gap-2 text-sm"><p className="flex items-center gap-2"><MailCheck className="size-4 text-primary"/>{access.emailHint}</p><p className="flex items-center gap-2"><Smartphone className="size-4 text-primary"/>{access.mobileHint}</p></div>{challengeId ? <div className="mt-7">
    <p role="status" className="mb-5 flex gap-2 rounded-xl bg-tone-certs/10 p-3 text-sm"><MailCheck className="mt-0.5 size-4 shrink-0 text-tone-certs"/>{note || "Enter the 4-digit code we sent you."}</p>
    <InputOTP autoFocus maxLength={4} value={code} onChange={setCode} onComplete={(v: string) => void verifyCode(v)} disabled={busy} inputMode="numeric" aria-label="4-digit code" containerClassName="justify-center"><InputOTPGroup>{[0,1,2,3].map(index=><InputOTPSlot key={index} index={index} className="size-14 text-xl"/>)}</InputOTPGroup></InputOTP>
    <Button className="mt-5 w-full" size="lg" disabled={busy||code.length!==4} onClick={()=>void verifyCode()}>{busy&&<LoaderCircle className="animate-spin"/>}Verify code</Button>
    <Button variant="ghost" className="mt-2 w-full" disabled={busy||cooldown>0} onClick={()=>void sendCode()}>{cooldown>0?`Send again in ${cooldown}s`:"Send a new code"}</Button>
    <p className="mt-2 text-center text-xs text-muted-foreground">Can't find the email? Check your spam folder.</p></div>
    : <Button className="mt-7 w-full" size="lg" disabled={busy} onClick={()=>void sendCode()}>{busy&&<LoaderCircle className="animate-spin"/>}Send verification code</Button>}{error&&<p role="alert" className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}</section></main>;
  return <StaffContext.Provider value={{ roles: access.roles }}>{children}</StaffContext.Provider>;
}