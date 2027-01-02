import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { FrameSkeleton } from "@/components/AppFrame";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // Read the saved sign-in locally: every server function still verifies the token itself,
    // so a network round trip here would only slow down each page change.
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.user) {
      try { if (location.href.startsWith("/") && !location.href.startsWith("//")) sessionStorage.setItem("utsara_after_auth", location.href); } catch {}
      throw redirect({ to: "/auth" });
    }
    return { user: data.session.user };
  },
  // Sent with the first response, so the page has its shape before the app has started.
  pendingComponent: () => <FrameSkeleton label="Loading your workspace" />,
  pendingMinMs: 0,
  component: () => <Outlet />,
});