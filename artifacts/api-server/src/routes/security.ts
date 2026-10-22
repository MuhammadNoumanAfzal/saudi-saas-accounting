import {Router} from 'express';
import {clerkClient,getAuth} from '@clerk/express';
import {db} from '@workspace/db';
import {sql} from 'drizzle-orm';
import {getOrCreateLocalUser,requireAuthentication} from '../middlewares/auth';
import {rateLimit} from '../middlewares/rateLimit';
const router=Router();
router.use('/security',requireAuthentication,rateLimit({windowMs:60000,max:15}));
router.use('/security',(req,res,next)=>{
 res.set('Cache-Control','private, no-store');res.set('X-Content-Type-Options','nosniff');
 if(req.method==='POST'){
  const origin=req.get('Origin'),allowed=[process.env.FRONTEND_URL,...(process.env.ALLOWED_FRONTEND_ORIGINS||'').split(',')].filter(Boolean);
  if(process.env.NODE_ENV!=='production')for(const host of ['localhost','127.0.0.1'])for(const port of [5173,5174,5175,5176])allowed.push('http://'+host+':'+port);
  if(req.get('Sec-Fetch-Site')==='cross-site'||origin&&!allowed.includes(origin)||!origin&&req.headers.cookie&&!req.get('Authorization'))return void res.status(403).json({error:'Session action requires an allowed origin or bearer authentication.'});
 }
 next();
});
router.get('/security/sessions',async(req,res)=>{
 try{
  const auth=getAuth(req),page=Number(req.query.page||1);
  if(!Number.isSafeInteger(page)||page<1||page>1000)return void res.status(400).json({error:'Invalid session page.'});
  const result=await clerkClient.sessions.getSessionList({userId:auth.userId!,status:'active',limit:25,offset:(page-1)*25});
  res.set('Cache-Control','private, no-store').json({items:result.data.map(s=>({id:s.id,current:s.id===auth.sessionId,status:s.status,lastActiveAt:s.lastActiveAt,createdAt:s.createdAt})),total:result.totalCount});
 }catch{res.status(503).json({error:'Clerk sessions could not be loaded. Try again later.'});}
});
router.post('/security/sessions/revoke',async(req,res)=>{
 if(typeof req.body?.preserveCurrent!=='boolean')return void res.status(400).json({error:'Explicitly choose whether to keep the current session.'});
 const preserve=req.body.preserveCurrent;let affected=0;
 try{
  const auth=getAuth(req),user=await getOrCreateLocalUser(req);
  if(!user)return void res.status(401).json({error:'Unauthorized'});
  const evidence=async(result:string)=>db.execute(sql`insert into account_security_events(user_id,action,result,affected_count,preserve_current) values(${user.id}::uuid,'sessions.revoke',${result},${affected},${preserve})`);
  // Snapshot before revocation avoids offset pagination skipping records as sessions disappear.
  const result=await clerkClient.sessions.getSessionList({userId:auth.userId!,status:'active',limit:500,offset:0});
  if(result.totalCount>500)return void res.status(409).json({error:'More than 500 sessions exist. Use Clerk account settings or support to review this account.'});
  const targets=result.data.filter(s=>!preserve||s.id!==auth.sessionId).sort((a,b)=>Number(a.id===auth.sessionId)-Number(b.id===auth.sessionId));
  await evidence('REQUESTED');
  try{
   for(const session of targets){await clerkClient.sessions.revokeSession(session.id);affected++;}
   await evidence('COMPLETED');
   res.set('Cache-Control','private, no-store').json({revoked:affected,preservedCurrent:preserve,currentRevoked:targets.some(s=>s.id===auth.sessionId)});
  }catch{
   await evidence(affected?'PARTIAL':'FAILED');
   res.status(502).json({error:'Session revocation was not fully completed. Refresh sessions before retrying.',revoked:affected,partial:true});
  }
 }catch{res.status(503).json({error:'Session action or audit persistence failed. Refresh sessions to verify the outcome.',revoked:affected});}
});
export default router;
