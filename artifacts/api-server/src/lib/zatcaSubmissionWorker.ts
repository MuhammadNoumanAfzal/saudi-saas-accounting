import {processSubmission} from './zatcaSubmission';
import {logger} from './logger';
export function startZatcaSubmissionWorker(){
 if(process.env.ZATCA_SUBMISSION_WORKER_ENABLED==='false')return ()=>{};
 let running=false,stopped=false;
 const tick=async()=>{if(running||stopped)return;running=true;try{for(let n=0;n<5;n++)if(!await processSubmission())break;}catch(err){logger.error({err},'ZATCA submission worker failed');}finally{running=false;}};
 const timer=setInterval(()=>void tick(),3000);timer.unref();void tick();return ()=>{stopped=true;clearInterval(timer);};
}
