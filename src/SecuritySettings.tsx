import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, ShieldCheck, KeyRound, Mail, Monitor, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import { supabase } from "./lib/supabase";
import { useBusiness } from "./AuthGate";

type Factor={id:string;friendly_name:string;status:string;factor_type:string};
type ActivityLog={id:string;action:string;entity:string;entity_id:string|null;actor_id:string|null;occurred_at:string;metadata:Record<string,unknown>|null};
export default function SecuritySettings(){
 const {businessId}=useBusiness();
 const [email,setEmail]=useState(""),[emailVerified,setEmailVerified]=useState(false),[factors,setFactors]=useState<Factor[]>([]),[activity,setActivity]=useState<ActivityLog[]>([]);
 const [sessionExpiry,setSessionExpiry]=useState<number|null>(null),[password,setPassword]=useState(""),[code,setCode]=useState(""),[pending,setPending]=useState<{id:string;qr:string;secret:string}|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 async function load(){
  if(!supabase)return;
  const [{data:userData,error:userError},{data:factorData,error:factorError},{data:sessionData}] = await Promise.all([supabase.auth.getUser(),supabase.auth.mfa.listFactors(),supabase.auth.getSession()]);
  if(userError)throw userError;if(factorError)throw factorError;
  setEmail(userData.user?.email??"");setEmailVerified(Boolean(userData.user?.email_confirmed_at));
  setFactors([...(factorData.totp??[]),...(factorData.phone??[])] as Factor[]);
  setSessionExpiry(sessionData.session?.expires_at??null);
  const {data:logs,error:logsError}=await supabase.from("business_activity_logs").select("id,action,entity,entity_id,actor_id,occurred_at,metadata").eq("business_id",businessId).order("occurred_at",{ascending:false}).limit(20);
  if(!logsError)setActivity((logs??[]) as ActivityLog[]);
 }
 useEffect(()=>{let active=true;void load().catch(e=>{if(active)setError(e instanceof Error?e.message:"Could not load account security.");});return()=>{active=false;};},[businessId]);
 async function perform(action:()=>Promise<void>){
  setBusy(true);setError("");setMessage("");
  try{await action();await load();}catch(e){setError(e instanceof Error?e.message:"Security action failed.");}finally{setBusy(false);}
 }
 async function enroll(){
  if(!supabase)return;
  await perform(async()=>{const {data,error}=await supabase!.auth.mfa.enroll({factorType:"totp",friendlyName:"MOSAIC authenticator"});if(error)throw error;setPending({id:data.id,qr:data.totp.qr_code,secret:data.totp.secret});setMessage("Scan the QR code with an authenticator app, then enter its six-digit code to finish enrollment.");});
 }
 async function verifyEnrollment(){
  if(!supabase||!pending)return;
  await perform(async()=>{const {data:challenge,error:challengeError}=await supabase!.auth.mfa.challenge({factorId:pending.id});if(challengeError)throw challengeError;const {error}=await supabase!.auth.mfa.verify({factorId:pending.id,challengeId:challenge.id,code:code.trim()});if(error)throw error;setPending(null);setCode("");setMessage("Authenticator verification completed. Keep a second secure factor available for account recovery.");});
 }
 async function removeFactor(id:string){
  if(!supabase||!window.confirm("Remove this authenticator from your account? You may need another sign-in method."))return;
  await perform(async()=>{const {error}=await supabase!.auth.mfa.unenroll({factorId:id});if(error)throw error;await supabase!.auth.refreshSession();setMessage("Authenticator removed.");});
 }
 async function resendVerification(){
  if(!supabase||!email)return;
  await perform(async()=>{const {error}=await supabase!.auth.resend({type:"signup",email,options:{emailRedirectTo:window.location.origin+"/app"}});if(error)throw error;setMessage("A new verification email has been requested. Check your inbox and spam folder.");});
 }
 async function changePassword(event:FormEvent){
  event.preventDefault();if(!supabase)return;
  await perform(async()=>{if(password.length<12)throw new Error("Use at least 12 characters for a new password.");const {error}=await supabase!.auth.updateUser({password});if(error)throw error;setPassword("");setMessage("Password updated. Your other signed-in sessions should be reviewed.");});
 }
 async function revokeOtherSessions(){
  if(!supabase||!window.confirm("Sign out all other sessions for this account? This browser session will remain signed in."))return;
  await perform(async()=>{const {error}=await supabase!.auth.signOut({scope:"others"});if(error)throw error;setMessage("Other sessions have been signed out.");});
 }
 return <div className="security-settings">
  <section className="panel"><div className="panel-title"><div><span className="eyebrow">ACCOUNT PROTECTION</span><h2>Sign-in security</h2></div><ShieldCheck/></div>
   <div className="security-status-grid"><div><Mail/><span><strong>Email address</strong><small>{email||"Not available"}</small></span><span className={emailVerified?"security-good":"security-pending"}>{emailVerified?"Verified":"Not verified"}</span></div><div><Monitor/><span><strong>Current browser session</strong><small>{sessionExpiry?("Session token expires "+new Date(sessionExpiry*1000).toLocaleString()):"Session expiry unavailable"}</small></span><span className="security-good">Active</span></div><div><Smartphone/><span><strong>Authenticator factors</strong><small>{factors.filter(f=>f.status==="verified").length} verified factor(s)</small></span><span className={factors.some(f=>f.status==="verified")?"security-good":"security-pending"}>{factors.some(f=>f.status==="verified")?"Enabled":"Not enabled"}</span></div></div>
   {!emailVerified&&<button className="button button-outline" type="button" disabled={busy||!email} onClick={()=>void resendVerification()}><Mail size={15}/> Resend verification email</button>}
  </section>
  <section className="panel"><div className="panel-title"><div><span className="eyebrow">MULTI-FACTOR AUTHENTICATION</span><h2>Authenticator app</h2></div><KeyRound/></div><p className="muted">Add a time-based one-time password from an authenticator app. Enrollment and verification are handled by Supabase Auth.</p>
   {factors.map(factor=><div className="data-row" key={factor.id}><div><strong>{factor.friendly_name||"Authenticator"}</strong><small>{factor.factor_type.toUpperCase()} · {factor.status}</small></div><button className="icon-action" type="button" disabled={busy} aria-label="Remove authenticator" onClick={()=>void removeFactor(factor.id)}><Trash2 size={15}/></button></div>)}
   {pending?<div className="mfa-enrollment"><p>Scan this QR code using your authenticator app.</p><img src={pending.qr} alt="Authenticator enrollment QR code"/><label>Setup key<input readOnly value={pending.secret}/></label><form className="record-form" onSubmit={e=>{e.preventDefault();void verifyEnrollment();}}><label>Six-digit verification code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))}/></label><button className="button button-primary" disabled={busy||code.length!==6}>{busy?"Verifying…":"Verify and enable"}</button></form></div>:<button className="button button-primary" type="button" disabled={busy||factors.some(f=>f.status==="verified")} onClick={()=>void enroll()}><ShieldCheck size={15}/> Set up authenticator</button>}
   <p className="muted">Enrolled users are prompted for an authenticator code at password sign-in. Database-level AAL2 enforcement still requires a separate restrictive RLS policy rollout and verification. Keep a second authenticator or a secure recovery method before removing your only factor.</p>
  </section>
  <section className="panel"><div className="panel-title"><div><span className="eyebrow">CREDENTIAL MANAGEMENT</span><h2>Change password</h2></div><KeyRound/></div><form className="record-form" onSubmit={changePassword}><label>New password<input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 12 characters"/></label><button className="button button-outline" disabled={busy||password.length<12}>Update password</button></form><div className="backup-notice"><strong>Session management</strong><p>This action revokes other sessions. The current browser remains signed in. Individual device names and remote device inventory are not exposed by the current client-side authentication setup.</p><button className="button button-outline" type="button" disabled={busy} onClick={()=>void revokeOtherSessions()}><RefreshCw size={15}/> Sign out other sessions</button></div></section>
  {(message||error)&&<section className="panel">{message&&<p className="sync-message" role="status">{message}</p>}{error&&<p className="form-error" role="alert">{error}</p>}</section>}
  <section className="panel"><div className="panel-title"><div><span className="eyebrow">BUSINESS AUDIT TRAIL</span><h2>Recent security and account activity</h2></div><CheckCircle2/></div>{!activity.length?<p className="muted">No activity events are available to this account, or no events have been recorded yet.</p>:<div className="data-list">{activity.map(item=><div className="data-row" key={item.id}><div><strong>{item.action.replace(/_/g," ")}</strong><small>{item.entity} · {item.entity_id??"Account"} · {new Date(item.occurred_at).toLocaleString()}</small></div></div>)}</div>}<p className="muted">Audit visibility is governed by the business activity log's database policies. This list is read-only.</p></section>
 </div>;
}
