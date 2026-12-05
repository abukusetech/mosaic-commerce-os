import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed." });

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json(401, { error: "Sign in again before deleting this business." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(500, { error: "Account deletion is not configured on the server." });
  }

  let businessId = "";
  let confirmation = "";
  try {
    const body = await req.json();
    businessId = typeof body.business_id === "string" ? body.business_id : "";
    confirmation = typeof body.confirmation === "string" ? body.confirmation : "";
  } catch {
    return json(400, { error: "Invalid deletion request." });
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(businessId)) {
    return json(400, { error: "A valid business account is required." });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData.user;
  if (userError || !user) return json(401, { error: "Your session is invalid. Sign in again." });

  const { data: business, error: businessError } = await admin
    .from("businesses")
    .select("id,name,owner_id")
    .eq("id", businessId)
    .maybeSingle();
  if (businessError) return json(500, { error: "Could not verify business ownership." });
  if (!business || business.owner_id !== user.id) {
    return json(403, { error: "Only the business owner can permanently delete this account." });
  }
  if (confirmation !== business.name) {
    return json(400, { error: "The business name confirmation does not match." });
  }

  const { data: ownedBusinesses, error: ownedError } = await admin
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id);
  if (ownedError) return json(500, { error: "Could not verify the owner's other business accounts." });
  if ((ownedBusinesses ?? []).length !== 1) {
    return json(409, { error: "This login owns other business accounts. Transfer or close those accounts first; this action will not delete them." });
  }

  const { data: otherMemberships, error: membershipError } = await admin
    .from("business_memberships")
    .select("business_id")
    .eq("user_id", user.id)
    .neq("business_id", businessId)
    .limit(1);
  if (membershipError) return json(500, { error: "Could not verify the owner's other workspace access." });
  if ((otherMemberships ?? []).length > 0) {
    return json(409, { error: "This login also has access to another business. Remove or transfer that access before deleting the login." });
  }

  // The verified auth.users deletion cascades through the owner's business,
  // its business-scoped records, memberships, and the owner's profile.
  // Staff auth identities remain intact, but all membership access to this
  // business is removed by the business cascade.
  const { error: deletionError } = await admin.auth.admin.deleteUser(user.id);
  if (deletionError) return json(500, { error: "The account could not be deleted. No success was reported." });

  return json(200, { success: true });
});
