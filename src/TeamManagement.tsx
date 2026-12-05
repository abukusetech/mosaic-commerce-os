import { useEffect, useState, type FormEvent } from "react";
import { useBusiness } from "./AuthGate";
import { supabase } from "./lib/supabase";
import { dateLabel } from "./lib/format";
import { Copy, ShieldCheck, UserPlus, Trash2, History, Mail, UserCheck, UserX, Save } from "lucide-react";

type Role="owner"|"admin"|"manager"|"cashier"|"stock_controller"|"staff";
type PermissionKey="sales.read"|"sales.write"|"inventory.read"|"inventory.write"|"customers.read"|"customers.write"|"procurement.read"|"procurement.write"|"finance.read"|"finance.write"|"reports.read"|"team.read"|"transactions.approve";
type Member={business_id:string;user_id:string;role:Role;created_at:string;permissions:Record<string,boolean>;status:"active"|"suspended";suspended_at?:string};
type Invitation={id:string;email:string;role:Role;invite_code:string;status:string;expires_at:string;created_at:string};
type Activity={id:string;actor_id:string|null;action:string;entity:string;entity_id:string|null;occurred_at:string;metadata:Record<string,unknown>};
const permissions:{key:PermissionKey;label:string}[]=[
 {key:"sales.read",label:"View sales and receipts"},{key:"sales.write",label:"Record and edit sales"},
 {key:"inventory.read",label:"View inventory"},{key:"inventory.write",label:"Manage stock and products"},
 {key:"customers.read",label:"View customers"},{key:"customers.write",label:"Manage customer records"},
 {key:"procurement.read",label:"View procurement"},{key:"procurement.write",label:"Manage suppliers and purchase orders"},
 {key:"finance.read",label:"View financial information"},{key:"finance.write",label:"Record and manage financial data"},
 {key:"reports.read",label:"View business reports"},{key:"team.read",label:"View team activity"},{key:"transactions.approve",label:"Approve or reject purchase orders"},
];
const roles:Role[]=["manager","cashier","stock_controller","staff"];
const roleLabel=(role:Role)=>({owner:"Owner",admin:"Administrator",manager:"Manager",cashier:"Cashier",stock_controller:"Stock controller",staff:"Staff"}[role]);
function defaults(role:Role,key:PermissionKey){
 if(role==="owner"||role==="admin")return true;
 if(role==="manager")return ["sales.read","sales.write","inventory.read","inventory.write","customers.read","customers.write","procurement.read","procurement.write","finance.read","reports.read","team.read"].includes(key);
 if(role==="cashier")return ["sales.read","sales.write","customers.read","customers.write"].includes(key);
 if(role==="stock_controller")return ["inventory.read","inventory.write","procurement.read","procurement.write"].includes(key);
 return ["sales.read","sales.write","inventory.read","customers.read","customers.write"].includes(key);
}
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function TeamManagement(){
 const {businessId,role}=useBusiness();
 const [members,setMembers]=useState<Member[]>([]);
 const [profiles,setProfiles]=useState<Record<string,{full_name:string;phone:string}>>({});
 const [invitations,setInvitations]=useState<Invitation[]>([]);
 const [activity,setActivity]=useState<Activity[]>([]);
 const [currentUserId,setCurrentUserId]=useState("");
 const [myFullName,setMyFullName]=useState("");
 const [myPhone,setMyPhone]=useState("");
 const [email,setEmail]=useState("");
 const [inviteRole,setInviteRole]=useState<Role>("cashier");
 const [accountId,setAccountId]=useState("");
 const [accountRole,setAccountRole]=useState<Role>("staff");
 const [selectedMember,setSelectedMember]=useState("");
 const [permissionDraft,setPermissionDraft]=useState<Record<string,boolean>>({});
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const canManage=role==="owner"||role==="admin";

 async function load(){
  if(!supabase)return;
  setLoading(true);setError("");
  const [{data:userData,error:userError},{data:memberRows,error:memberError},{data:inviteRows,error:inviteError},{data:activityRows,error:activityError},{data:profileRows,error:profileError}]=await Promise.all([
   supabase.auth.getUser(),
   supabase.from("business_memberships").select("business_id,user_id,role,created_at,permissions,status,suspended_at").eq("business_id",businessId).order("created_at"),
   supabase.from("business_invitations").select("id,email,role,invite_code,status,expires_at,created_at").eq("business_id",businessId).order("created_at",{ascending:false}),
   supabase.from("business_activity_logs").select("id,actor_id,action,entity,entity_id,occurred_at,metadata").eq("business_id",businessId).order("occurred_at",{ascending:false}).limit(50),
   supabase.from("profiles").select("id,full_name,phone")
  ]);
  if(userError||memberError||inviteError||activityError||profileError)setError((userError??memberError??inviteError??activityError??profileError)?.message??"Could not load team records.");
  else{
   setCurrentUserId(userData.user?.id??"");
   const ownProfile=(profileRows??[]).find(row=>row.id===userData.user?.id);setMyFullName(ownProfile?.full_name??"");setMyPhone(ownProfile?.phone??"");
   setMembers((memberRows??[]) as Member[]);
   setProfiles(Object.fromEntries((profileRows??[]).map(row=>[row.id,{full_name:row.full_name??"",phone:row.phone??""}])));
   setInvitations((inviteRows??[]) as Invitation[]);
   setActivity((activityRows??[]) as Activity[]);
  }
  setLoading(false);
 }
 useEffect(()=>{void load();},[businessId]);
 useEffect(()=>{const member=members.find(row=>row.user_id===selectedMember);setPermissionDraft(member?.permissions??{});},[selectedMember,members]);

 async function saveOwnProfile(event:FormEvent){
  event.preventDefault();if(!supabase||!currentUserId)return;
  setBusy(true);setError("");setMessage("");
  const {error:profileError}=await supabase.from("profiles").upsert({id:currentUserId,full_name:myFullName.trim(),phone:myPhone.trim(),updated_at:new Date().toISOString()},{onConflict:"id"});
  if(profileError)setError(profileError.message);else setMessage("Your employee profile was updated.");
  setBusy(false);
 }
 async function createInvitation(event:FormEvent){
  event.preventDefault();if(!supabase||!canManage)return;
  if(!email.trim())return setError("Enter the employee's email address.");
  setBusy(true);setError("");setMessage("");
  const {data,error:inviteError}=await supabase.from("business_invitations").insert({business_id:businessId,email:email.trim().toLowerCase(),role:inviteRole,created_by:currentUserId}).select("invite_code").single();
  if(inviteError)setError(inviteError.message);
  else{
   const url=window.location.origin+"/app?invite="+data.invite_code;
   try{await navigator.clipboard.writeText(url);setMessage("Invitation created. The invite link has been copied; send it to the employee.");}
   catch{setMessage("Invitation created. Copy this link and send it to the employee: "+url);}
   setEmail("");await load();
  }
  setBusy(false);
 }
 async function addExisting(event:FormEvent){
  event.preventDefault();if(!supabase||!canManage)return;
  const id=accountId.trim();
  if(!uuidPattern.test(id))return setError("Enter a valid MOSAIC account ID.");
  if(members.some(member=>member.user_id===id))return setError("This account is already a member.");
  if(id===currentUserId)return setError("You are already a member.");
  if(role==="admin"&&accountRole!=="staff")return setError("Administrators can only add staff members.");
  setBusy(true);setError("");setMessage("");
  const {error:insertError}=await supabase.from("business_memberships").insert({business_id:businessId,user_id:id,role:accountRole,status:"active"});
  if(insertError)setError(insertError.message);else{setAccountId("");setMessage("Team member added.");await load();}
  setBusy(false);
 }
 async function updateMember(member:Member,patch:Partial<Member>){
  if(!supabase||!canManage||member.role==="owner")return;
  if(role==="admin"&&member.role!=="staff")return;
  setBusy(true);setError("");setMessage("");
  const {error:updateError}=await supabase.from("business_memberships").update({...patch,updated_at:new Date().toISOString()}).eq("business_id",businessId).eq("user_id",member.user_id);
  if(updateError)setError(updateError.message);else{setMessage("Team member settings saved.");await load();}
  setBusy(false);
 }
 async function savePermissions(){
  const member=members.find(row=>row.user_id===selectedMember);if(!member)return;
  await updateMember(member,{permissions:permissionDraft});
 }
 async function removeMember(member:Member){
  if(!supabase||!canManage||member.role==="owner")return;
  if(role==="admin"&&member.role!=="staff")return;
  if(!window.confirm("Remove this employee from the business workspace?"))return;
  setBusy(true);setError("");setMessage("");
  const {error:deleteError}=await supabase.from("business_memberships").delete().eq("business_id",businessId).eq("user_id",member.user_id);
  if(deleteError)setError(deleteError.message);else{setSelectedMember("");setMessage("Employee access removed.");await load();}
  setBusy(false);
 }
 async function revokeInvite(invite:Invitation){
  if(!supabase||!canManage||invite.status!=="pending")return;
  if(!window.confirm("Revoke this invitation?"))return;
  setBusy(true);const {error:revokeError}=await supabase.from("business_invitations").update({status:"revoked"}).eq("business_id",businessId).eq("id",invite.id);
  if(revokeError)setError(revokeError.message);else await load();setBusy(false);
 }
 async function copyAccountId(){
  try{await navigator.clipboard.writeText(currentUserId);setMessage("Account ID copied.");}
  catch{setMessage("Clipboard access was blocked. Select and copy the account ID shown below.");}
 }
 async function copyInvite(invite:Invitation){
  const url=window.location.origin+"/app?invite="+invite.invite_code;
  try{await navigator.clipboard.writeText(url);setMessage("Invitation link copied.");}
  catch{setMessage(url);}
 }

 const performance=[...activity.reduce((map,item)=>{const key=item.actor_id??"system";const current=map.get(key)??{actor:key,events:0,sales:0,stock:0};current.events++;if(item.entity==="commerce_entries"&&item.action==="insert"&&item.metadata?.record_kind==="sale")current.sales++;if(item.entity==="inventory_movements"&&item.action==="insert")current.stock++;map.set(key,current);return map;},new Map<string,{actor:string;events:number;sales:number;stock:number}>()).values()].sort((a,b)=>b.events-a.events);
 return <div className="team-page">
  <section className="panel"><div className="panel-title"><div><span className="eyebrow">ACCESS CONTROL</span><h2>Business team</h2></div><ShieldCheck/></div>
   <p className="muted">Invite employees, assign operating roles and control access to business information.</p>
   <div className="team-account-id"><div><span className="eyebrow">YOUR MOSAIC ACCOUNT ID</span><strong>{currentUserId||"Loading account ID…"}</strong></div><button type="button" className="button button-outline" onClick={()=>void copyAccountId()} disabled={!currentUserId}><Copy size={15}/> Copy ID</button></div>
  </section>
  <section className="panel"><div className="panel-title"><div><span className="eyebrow">EMPLOYEE PROFILE</span><h2>Your profile details</h2></div><UserCheck/></div><form className="record-form" onSubmit={saveOwnProfile}><div className="form-grid"><label>Full name<input required maxLength={120} value={myFullName} onChange={e=>setMyFullName(e.target.value)}/></label><label>Phone number<input value={myPhone} onChange={e=>setMyPhone(e.target.value)}/></label></div><button className="button button-outline" disabled={busy}><Save size={15}/> Save my profile</button></form></section>
  {canManage&&<section className="panel"><div className="panel-title"><div><span className="eyebrow">EMPLOYEE INVITATIONS</span><h2>Invite by email</h2></div><Mail/></div>
   <form className="record-form" onSubmit={createInvitation}><div className="form-grid"><label>Employee email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="employee@example.com"/></label><label>Role<select value={inviteRole} onChange={e=>setInviteRole(e.target.value as Role)}>{roles.filter(value=>role==="owner"||value==="staff").map(value=><option key={value} value={value}>{roleLabel(value)}</option>)}</select></label></div><button className="button button-primary" disabled={busy}><UserPlus size={15}/> {busy?"Creating…":"Create invitation link"}</button></form>
   <p className="muted">MOSAIC creates a secure, expiring invitation link and copies it for you to send. Email delivery is not automatic until an email provider is connected.</p>
   {invitations.length>0&&<div className="data-list"><strong>Recent invitations</strong>{invitations.map(invite=><div className="data-row" key={invite.id}><div><strong>{invite.email}</strong><small>{roleLabel(invite.role)} · {invite.status.toUpperCase()} · Expires {dateLabel(invite.expires_at)}</small></div><div className="data-row-end">{invite.status==="pending"&&<><button type="button" className="icon-action" aria-label="Copy invitation link" onClick={()=>void copyInvite(invite)}><Copy size={15}/></button><button type="button" className="icon-action" aria-label="Revoke invitation" onClick={()=>void revokeInvite(invite)}><Trash2 size={15}/></button></>}</div></div>)}</div>}
  </section>}
  {canManage&&<section className="panel"><div className="panel-title"><div><span className="eyebrow">EXISTING ACCOUNTS</span><h2>Add an existing MOSAIC user</h2></div><UserPlus/></div>
   <form className="record-form" onSubmit={addExisting}><div className="form-grid"><label>Account ID<input required value={accountId} onChange={e=>setAccountId(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"/></label><label>Role<select value={accountRole} onChange={e=>setAccountRole(e.target.value as Role)}>{roles.filter(value=>role==="owner"||value==="staff").map(value=><option key={value} value={value}>{roleLabel(value)}</option>)}</select></label></div><button className="button button-outline" disabled={busy}>Add existing account</button></form>
  </section>}
  <section className="panel"><div className="panel-title"><div><span className="eyebrow">WORKSPACE ACCESS</span><h2>Employees and permissions</h2></div><span className="chart-unit">{members.length} members</span></div>
   {loading?<div className="empty-state compact-empty"><p>Loading team members…</p></div>:!members.length?<div className="empty-state compact-empty"><p>No team members are available.</p></div>:<div className="data-list">{members.map(member=><div className="data-row team-member-row" key={member.user_id}><div className="team-member-info"><strong>{member.user_id===currentUserId?"You":profiles[member.user_id]?.full_name||"Employee"}</strong><small>{profiles[member.user_id]?.phone?profiles[member.user_id].phone+" · ":""}{roleLabel(member.role)} · {member.status.toUpperCase()} · {member.user_id} · Added {dateLabel(member.created_at)}</small></div><div className="team-member-actions">{member.role==="owner"?<span className="purchase-status received">Owner</span>:canManage&&(role==="owner"||member.role==="staff")?<><select aria-label={"Role for "+member.user_id} value={member.role} disabled={busy} onChange={e=>void updateMember(member,{role:e.target.value as Role})}>{roles.filter(value=>role==="owner"||value==="staff").map(value=><option key={value} value={value}>{roleLabel(value)}</option>)}</select><button type="button" className="icon-action" aria-label="Edit permissions" onClick={()=>setSelectedMember(member.user_id)}><ShieldCheck size={15}/></button><button type="button" className="icon-action" aria-label={member.status==="active"?"Suspend employee":"Reactivate employee"} disabled={busy} onClick={()=>void updateMember(member,{status:member.status==="active"?"suspended":"active",suspended_at:member.status==="active"?new Date().toISOString():undefined})}>{member.status==="active"?<UserX size={15}/>:<UserCheck size={15}/>}</button><button type="button" className="icon-action" aria-label="Remove employee" disabled={busy} onClick={()=>void removeMember(member)}><Trash2 size={15}/></button></>:<span className="purchase-status draft">{member.role}</span>}</div></div>)}</div>}
  </section>
  {selectedMember&&<section className="panel"><div className="panel-title"><div><span className="eyebrow">CUSTOM ACCESS RULES</span><h2>Permissions for {selectedMember===currentUserId?"your account":selectedMember.slice(0,8)}</h2></div></div><div className="permission-grid">{permissions.map(item=><label className="permission-item" key={item.key}><input type="checkbox" checked={permissionDraft[item.key]??defaults(members.find(row=>row.user_id===selectedMember)?.role??"staff",item.key)} onChange={e=>setPermissionDraft(current=>({...current,[item.key]:e.target.checked}))}/><span>{item.label}</span></label>)}</div><div className="backup-actions"><button type="button" className="button button-primary" disabled={busy} onClick={()=>void savePermissions()}><Save size={15}/> Save permissions</button><button type="button" className="button button-outline" onClick={()=>setSelectedMember("")}>Close</button></div></section>}
  <section className="panel"><div className="panel-title"><div><span className="eyebrow">STAFF PERFORMANCE</span><h2>Recent operational activity</h2></div><History/></div><p className="muted">Activity counts from the latest 50 audited events. Sales and stock figures are event counts, not revenue or productivity ratings.</p>{performance.length?<div className="data-list">{performance.map(item=><div className="data-row" key={item.actor}><div><strong>{item.actor==="system"?"System":profiles[item.actor]?.full_name||item.actor}</strong><small>{item.events} recorded actions · {item.sales} sales created · {item.stock} stock movements</small></div></div>)}</div>:<div className="empty-state compact-empty"><p>No employee activity is available yet.</p></div>}</section>
  <section className="panel"><div className="panel-title"><div><span className="eyebrow">ACCOUNT ACTIVITY</span><h2>Recent employee activity</h2></div><History/></div>{activity.length?<div className="data-list">{activity.map(item=><div className="data-row" key={item.id}><div><strong>{item.action.toUpperCase()} · {item.entity.replaceAll("_"," ")}</strong><small>{item.actor_id??"System"} · {dateLabel(item.occurred_at)} · {item.entity_id??"—"}</small></div></div>)}</div>:<div className="empty-state compact-empty"><p>No activity has been recorded yet. New record changes will appear here after the team migration is applied.</p></div>}</section>
  {message&&<p className="auth-message" role="status">{message}</p>}{error&&<p className="form-error" role="alert">{error}</p>}
  <aside className="backup-notice"><strong>Role and access notes</strong><p>Owners and administrators retain full business access. Managers receive broad operational access, cashiers focus on sales and customer records, and stock controllers focus on inventory and procurement. Custom permission settings override role defaults. Permanent deletion remains restricted to owners and administrators. Invitation links expire after seven days.</p></aside>
 </div>;
}
