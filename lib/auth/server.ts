import { createRemoteJWKSet, jwtVerify } from "jose";
import { HttpError, assertSameOrigin, json, readJson } from "../ai/server";
import { studioReturnPath } from "../seo/pages";

export type AuthEnv = { AI_DB: D1Database; GOOGLE_AUTH_ENABLED?: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string; STRIPE_EXPECT_LIVE?: string; LOCAL_PAYMENT_POLLING?: string };
type Identity = { id: string; email: string; guest_id: string };
const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const sessionName = "gc_account";
const stateName = "gc_google_state";
const mode = (env: AuthEnv) => env.STRIPE_EXPECT_LIVE === "true" ? "live" : "test";
export const authRequired = (env: AuthEnv) => env.GOOGLE_AUTH_ENABLED === "true";
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,"0")).join("");
const readCookie = (request: Request, name: string) => request.headers.get("Cookie")?.split(";").map(v=>v.trim()).find(v=>v.startsWith(name+"="))?.slice(name.length+1);
const readLoginState = (request: Request) => readCookie(request, stateName)?.split("~", 2) ?? [];
const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
function cookie(request: Request, name: string, value: string, age: number, path = "/") {
  return `${name}=${value}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
}
function origin(request: Request, env: AuthEnv) {
  const url = new URL(request.url);
  if (url.origin === "https://guitarcanvas.net") return url.origin;
  if (env.LOCAL_PAYMENT_POLLING === "true" && url.origin === "http://127.0.0.1:4317") return url.origin;
  throw new HttpError(400,"AUTH_ORIGIN","Sign in from guitarcanvas.net.");
}
export async function readIdentity(request: Request, env: AuthEnv): Promise<Identity | null> {
  if (!authRequired(env)) return null;
  const token = readCookie(request,sessionName);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return env.AI_DB.prepare(`SELECT u.id,u.email,u.guest_id FROM auth_users u JOIN auth_sessions s ON s.user_id=u.id
    WHERE s.token_hash=? AND s.mode=? AND s.expires_at>?`).bind(await hash(token),mode(env),Date.now()).first<Identity>();
}
export async function beginGoogleLogin(request: Request, env: AuthEnv) {
  assertSameOrigin(request);
  if (!authRequired(env) || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new HttpError(503,"AUTH_UNAVAILABLE","Google sign-in is temporarily unavailable.");
  const base=origin(request,env);const state=random();const verifier=random();const nonce=random();
  const returnPath = studioReturnPath(request.body ? (await readJson(request)).returnPath : undefined);
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)));
  const challenge=btoa(String.fromCharCode(...digest)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  await env.AI_DB.batch([
    env.AI_DB.prepare("DELETE FROM auth_states WHERE expires_at<?").bind(Date.now()),
    env.AI_DB.prepare("INSERT INTO auth_states(state_hash,verifier,nonce,expires_at) VALUES(?,?,?,?)").bind(await hash(state),verifier,nonce,Date.now()+600_000),
  ]);
  const url=new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:base+"/api/auth/google/callback",response_type:"code",scope:"openid email",state,nonce,code_challenge:challenge,code_challenge_method:"S256",prompt:"select_account"}).toString();
  const stateCookie = returnPath === "/" ? state : `${state}~${returnPath}`;
  return json({url:url.href},200,{"Set-Cookie":cookie(request,stateName,stateCookie,600,"/api/auth/google/callback")});
}

async function callback(request: Request, env: AuthEnv) {
  const base=origin(request,env);const url=new URL(request.url);const state=url.searchParams.get("state");
  const [cookieState, returnPath] = readLoginState(request);
  if (!authRequired(env) || !state || !/^[a-f0-9]{64}$/.test(state) || state!==cookieState) throw new Error("Invalid OAuth state");
  const saved=await env.AI_DB.prepare("DELETE FROM auth_states WHERE state_hash=? AND expires_at>? RETURNING *")
    .bind(await hash(state),Date.now()).first<{verifier:string;nonce:string}>();
  if (!saved || url.searchParams.has("error") || !url.searchParams.get("code")) throw new Error("Login not completed");
  const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({code:url.searchParams.get("code")!,client_id:env.GOOGLE_CLIENT_ID!,client_secret:env.GOOGLE_CLIENT_SECRET!,redirect_uri:base+"/api/auth/google/callback",grant_type:"authorization_code",code_verifier:saved.verifier}),signal:AbortSignal.timeout(20_000)});
  if (!response.ok) throw new Error("Token exchange failed");
  const tokens=await response.json() as {id_token?:string};if(!tokens.id_token)throw new Error("Missing identity");
  const {payload}=await jwtVerify(tokens.id_token,keys,{issuer:["https://accounts.google.com","accounts.google.com"],audience:env.GOOGLE_CLIENT_ID,algorithms:["RS256"],maxTokenAge:"10m",clockTolerance:5,requiredClaims:["sub","exp","iat","nonce","email","email_verified"]});
  if(payload.nonce!==saved.nonce || payload.email_verified!==true || typeof payload.email!=="string" || !payload.sub || (payload.azp && payload.azp!==env.GOOGLE_CLIENT_ID))throw new Error("Invalid identity");
  const userId=crypto.randomUUID();const guestId=crypto.randomUUID();
  // Only Google's stable verified subject identifies an account, never an email supplied by the browser.
  await env.AI_DB.batch([
    env.AI_DB.prepare("INSERT INTO paid_guests(id,token_hash,created_at) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM auth_users WHERE google_sub=?)").bind(guestId,await hash(random()),Date.now(),payload.sub),
    env.AI_DB.prepare("INSERT INTO auth_users(id,google_sub,email,guest_id,created_at) VALUES(?,?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email").bind(userId,payload.sub,payload.email,guestId,Date.now()),
  ]);
  const user=await env.AI_DB.prepare("SELECT id,email,guest_id FROM auth_users WHERE google_sub=?").bind(payload.sub).first<Identity>();if(!user)throw new Error("Missing account");
  const token=random();
  await env.AI_DB.batch([
    env.AI_DB.prepare("UPDATE paid_guests SET user_id=? WHERE id=?").bind(user.id,user.guest_id),
    env.AI_DB.prepare("DELETE FROM auth_sessions WHERE expires_at<?").bind(Date.now()),
    env.AI_DB.prepare("INSERT INTO auth_sessions(token_hash,user_id,mode,expires_at) VALUES(?,?,?,?)").bind(await hash(token),user.id,mode(env),Date.now()+30*86_400_000),
  ]);
  const headers=new Headers({Location:base+studioReturnPath(returnPath)+"?signin=success","Cache-Control":"no-store","Referrer-Policy":"no-referrer"});
  headers.append("Set-Cookie",cookie(request,sessionName,token,30*86400));
  headers.append("Set-Cookie",cookie(request,stateName,"",0,"/api/auth/google/callback"));
  headers.append("Set-Cookie",cookie(request,"gc_paid_guest","",0,"/api/payments"));
  return new Response(null,{status:303,headers});
}
export async function handleAuth(request: Request, env: AuthEnv) {
  try {
    const path=new URL(request.url).pathname;
    if(path==="/api/auth/status" && request.method==="GET") {
      const user=await readIdentity(request,env);
      return json({enabled:authRequired(env),user:user?{email:user.email}:null});
    }
    if(path==="/api/auth/google/callback" && request.method==="GET")return await callback(request,env);
    if(path==="/api/auth/logout" && request.method==="POST"){
      assertSameOrigin(request);const token=readCookie(request,sessionName);
      if(token)await env.AI_DB.prepare("DELETE FROM auth_sessions WHERE token_hash=?").bind(await hash(token)).run();
      return json({ok:true},200,{"Set-Cookie":cookie(request,sessionName,"",0)});
    }
    return json({message:"Not found."},404);
  } catch (error) {
    if (new URL(request.url).pathname !== "/api/auth/google/callback") {
      return error instanceof HttpError ? json({message:error.message},error.status) : json({message:"Sign-in service is temporarily unavailable."},503);
    }
    const [, returnPath] = readLoginState(request);
    return new Response(null,{status:303,headers:{Location:studioReturnPath(returnPath)+"?signin=failed","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Set-Cookie":cookie(request,stateName,"",0,"/api/auth/google/callback")}});
  }
}
