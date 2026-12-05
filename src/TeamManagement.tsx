import { useEffect, useState, type FormEvent } from "react";
import { useBusiness } from "./AuthGate";
import { supabase } from "./lib/supabase";
import { dateLabel } from "./lib/format";
import { Copy, ShieldCheck, UserPlus, Trash2 } from "lucide-react";

type Role = "owner" | "admin" | "staff";
type Member = { business_id: string; user_id: string; role: Role; created_at: string };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function TeamManagement() {
  const { businessId, role } = useBusiness();
  const [members, setMembers] = useState<Member[]>([]);
  const [accountId, setAccountId] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "staff">("staff");
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canManage = role === "owner" || role === "admin";

  async function loadMembers() {
    if (!supabase) return;
    setLoading(true);
    const [{ data: authData, error: authError }, { data, error: memberError }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("business_memberships").select("business_id,user_id,role,created_at").eq("business_id", businessId).order("created_at")
    ]);
    if (authError || memberError) setError((authError ?? memberError)?.message ?? "Could not load team members.");
    else {
      setCurrentUserId(authData.user?.id ?? "");
      setMembers((data ?? []) as Member[]);
    }
    setLoading(false);
  }
  useEffect(() => { void loadMembers(); }, [businessId]);

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !canManage) return;
    const id = accountId.trim();
    if (!uuidPattern.test(id)) return setError("Enter a valid MOSAIC account ID.");
    if (members.some(member => member.user_id === id)) return setError("This account is already a member.");
    if (id === currentUserId) return setError("You are already a member of this business.");
    if (role === "admin" && newRole !== "staff") return setError("Administrators can only add staff members.");
    setBusy(true); setError("");
    const { error: insertError } = await supabase.from("business_memberships").insert({ business_id: businessId, user_id: id, role: newRole });
    if (insertError) setError(insertError.message);
    else { setAccountId(""); await loadMembers(); }
    setBusy(false);
  }

  async function changeRole(member: Member, nextRole: "admin" | "staff") {
    if (!supabase || !canManage) return;
    if (role === "admin" && member.role !== "staff") return;
    setBusy(true); setError("");
    const { error: updateError } = await supabase.from("business_memberships").update({ role: nextRole }).eq("business_id", businessId).eq("user_id", member.user_id);
    if (updateError) setError(updateError.message);
    else await loadMembers();
    setBusy(false);
  }

  async function removeMember(member: Member) {
    if (!supabase || !canManage || member.role === "owner") return;
    if (role === "admin" && member.role !== "staff") return;
    if (!window.confirm("Remove this member from the business workspace?")) return;
    setBusy(true); setError("");
    const { error: deleteError } = await supabase.from("business_memberships").delete().eq("business_id", businessId).eq("user_id", member.user_id);
    if (deleteError) setError(deleteError.message);
    else await loadMembers();
    setBusy(false);
  }

  async function copyAccountId() {
    try { await navigator.clipboard.writeText(currentUserId); setError("Account ID copied."); }
    catch { setError("Clipboard access was blocked. Select and copy the account ID shown below."); }
  }

  return <div className="team-page">
    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">ACCESS CONTROL</span><h2>Business team</h2></div><ShieldCheck/></div>
      <p className="muted">Manage who can access this business and the level of access they hold.</p>
      <div className="team-account-id"><div><span className="eyebrow">YOUR MOSAIC ACCOUNT ID</span><strong>{currentUserId || "Loading account ID…"}</strong></div><button type="button" className="button button-outline" onClick={() => void copyAccountId()} disabled={!currentUserId}><Copy size={15}/> Copy ID</button></div>
    </section>
    {canManage && <section className="panel form-panel">
      <div className="panel-title"><div><span className="eyebrow">ADD AN EXISTING ACCOUNT</span><h2>Add team member</h2></div><UserPlus/></div>
      <p className="muted">The person must first create a MOSAIC account. Ask them to share their account ID, then assign their role here.</p>
      <form className="record-form" onSubmit={addMember}>
        <label>MOSAIC account ID<input required value={accountId} onChange={event => setAccountId(event.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"/></label>
        <label>Access role<select value={newRole} onChange={event => setNewRole(event.target.value as "admin" | "staff")}><option value="staff">Staff · daily operations</option>{role === "owner" && <option value="admin">Administrator · manage staff and settings</option>}</select></label>
        <button className="button button-primary" type="submit" disabled={busy}><UserPlus size={15}/> {busy ? "Saving…" : "Add member"}</button>
      </form>
    </section>}
    <section className="panel">
      <div className="panel-title"><div><span className="eyebrow">WORKSPACE ACCESS</span><h2>Members and roles</h2></div><span className="chart-unit">{members.length} members</span></div>
      {loading ? <div className="empty-state compact-empty"><p>Loading team members…</p></div> : !members.length ? <div className="empty-state compact-empty"><p>No membership records are available for this workspace.</p></div> : <div className="data-list">{members.map(member => <div className="data-row team-member-row" key={member.user_id}><div className="team-member-info"><strong>{member.user_id === currentUserId ? "You" : member.user_id}</strong><small>{member.role.toUpperCase()} · Added {dateLabel(member.created_at)}</small></div><div className="team-member-actions">{member.role === "owner" ? <span className="purchase-status received">Owner</span> : canManage && (role === "owner" || member.role === "staff") ? <select aria-label={"Role for " + member.user_id} value={member.role} disabled={busy} onChange={event => void changeRole(member, event.target.value as "admin" | "staff")}><option value="staff">Staff</option>{role === "owner" && <option value="admin">Admin</option>}</select> : <span className="purchase-status draft">{member.role}</span>}{canManage && member.role !== "owner" && (role === "owner" || member.role === "staff") && <button type="button" className="icon-action" aria-label={"Remove member " + member.user_id} disabled={busy} onClick={() => void removeMember(member)}><Trash2 size={15}/></button>}</div></div>)}</div>}
    </section>
    {error && <p className="auth-message" role="status">{error}</p>}
    <section className="backup-notice"><strong>Access rules</strong><p>Owners control all roles. Administrators can manage staff but cannot promote members to administrator or remove the owner. Staff access is limited by database permissions. Email invitations and automatic onboarding are not enabled yet; members are added using their existing account ID.</p></section>
  </div>;
}
