import { createContext, useContext, useEffect, useState } from "react";
import { ShieldCheck, LoaderCircle, MailCheck, Smartphone } from "@/components/icons";
import { getStaffAccess, sendStaffOtp, verifyStaffOtp } from "@/lib/staff-auth.functions";
import type { Database } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

type StaffRole = Database["public"]["Enums"]["app_role"];
type StaffContextValue = { roles: StaffRole[] };
const StaffContext = createContext<StaffContextValue>({ roles: [] });

export function useStaffAccess() {
  return useContext(StaffContext);
}

export function StaffAccessGate({ children }: { children: React.ReactNode }) {
  const [access, setAccess] = useState<Awaited<ReturnType<typeof getStaffAccess>> | null>(null);
  const [challengeId, setChallengeId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => { void getStaffAccess().then(setAccess).catch(() => setAccess({ authorized: false, verified: false, roles: [] })); }, []);

  async function sendCode() {
    setBusy(true); setMessage("");
    const result = await sendStaffOtp();
    if (result.ok) { setChallengeId(result.challengeId); setMessage(result.smsSent ? "The code was sent to your email and mobile number." : "The code was sent to your email. We could not send it to your mobile right now."); }
    else setMessage(result.message);
    setBusy(false);
  }

  async function verifyCode() {
    if (!challengeId || code.length !== 4) return;
    setBusy(true); setMessage("");
    const result = await verifyStaffOtp({ data: { challengeId, code } });
    if (result.ok) setAccess(await getStaffAccess());
    else setMessage(result.message);
    setBusy(false);
  }

  if (!access) return <div className="grid min-h-screen place-items-center"><LoaderCircle className="size-7 animate-spin text-primary" aria-label="Checking staff access" /></div>;
  if (!access.authorized) return <main className="grid min-h-screen place-items-center bg-muted/50 px-4"><section className="w-full max-w-md rounded-2xl border bg-card p-7 text-center shadow-xl"><ShieldCheck className="mx-auto size-12 text-destructive"/><h1 className="mt-5 font-display text-3xl font-semibold">Staff access required</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">Your account is signed in but has no active CerGeMA staff role. This area is for event organizers. Your registrations, entry passes and certificates are in My account.</p><Button asChild className="mt-6"><a href="/dashboard">Go to My account</a></Button></section></main>;
  if (!access.verified) return <main className="grid min-h-screen place-items-center bg-muted/50 px-4"><section className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-xl"><span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck/></span><h1 className="mt-5 font-display text-3xl font-semibold">Verify staff access</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">A 4-digit code will be sent to your registered email and mobile number.</p><div className="mt-5 grid gap-2 text-sm"><p className="flex items-center gap-2"><MailCheck className="size-4 text-primary"/>{access.emailHint}</p><p className="flex items-center gap-2"><Smartphone className="size-4 text-primary"/>{access.mobileHint}</p></div>{challengeId ? <div className="mt-7"><InputOTP maxLength={4} value={code} onChange={setCode} inputMode="numeric" containerClassName="justify-center"><InputOTPGroup>{[0,1,2,3].map(index=><InputOTPSlot key={index} index={index} className="size-12 text-lg"/>)}</InputOTPGroup></InputOTP><Button className="mt-5 w-full" size="lg" disabled={busy||code.length!==4} onClick={()=>void verifyCode()}>{busy&&<LoaderCircle className="animate-spin"/>}Verify code</Button><Button variant="ghost" className="mt-2 w-full" disabled={busy} onClick={()=>void sendCode()}>Send a new code</Button></div> : <Button className="mt-7 w-full" size="lg" disabled={busy} onClick={()=>void sendCode()}>{busy&&<LoaderCircle className="animate-spin"/>}Send verification code</Button>}{message&&<p role="status" className="mt-4 rounded-2xl bg-muted p-3 text-sm">{message}</p>}</section></main>;
  return <StaffContext.Provider value={{ roles: access.roles }}>{children}</StaffContext.Provider>;
}