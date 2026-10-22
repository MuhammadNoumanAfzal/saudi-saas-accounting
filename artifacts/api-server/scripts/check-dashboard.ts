import { pool } from '@workspace/db';
import { loadDashboardAnalytics } from '../src/lib/dashboardAnalytics';
loadDashboardAnalytics('91c185a4-6b95-4d36-ad1c-ee17b6327336',null,new Date('2026-10-10T12:00:00Z'))
  .then(result=>console.log(JSON.stringify(result))).catch(e=>{console.error(e.message,e.cause?.message||'');process.exitCode=1;}).finally(()=>pool.end());
