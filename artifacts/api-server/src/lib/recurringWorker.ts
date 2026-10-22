import {recurringTransaction,processRecurringJob} from './recurringInvoices';
import {logger} from './logger';

export async function runRecurringBatch(limit=5) {
 for(let i=0;i<Math.min(20,Math.max(1,limit));i++){
  if(!await recurringTransaction(c=>processRecurringJob(c)))break;
 }
}
export function startRecurringWorker() {
 if(process.env.RECURRING_WORKER_ENABLED==='false')return ()=>{};
 let stopped=false,running=false;
 const tick=async()=>{if(stopped||running)return;running=true;try{await runRecurringBatch();}catch(error){logger.error({err:error},'Recurring invoice worker failed');}finally{running=false;}};
 const timer=setInterval(()=>void tick(),30000);timer.unref();void tick();
 return ()=>{stopped=true;clearInterval(timer);};
}
