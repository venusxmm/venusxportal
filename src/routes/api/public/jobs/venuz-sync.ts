import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/venuz-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        if (!process.env["VENUZ_API_KEY"]) return Response.json({ skipped: "not configured" });
        const { runVenuzSync } = await import("@/lib/venuz.server");
        return Response.json(await runVenuzSync("cron", null));
      },
    },
  },
});
