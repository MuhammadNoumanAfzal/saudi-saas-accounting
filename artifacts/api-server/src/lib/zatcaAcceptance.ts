import {XMLParser,XMLValidator} from 'fast-xml-parser';
export type SubmissionType='CLEARANCE'|'REPORTING';
export type GatewayDecision={state:'ACCEPTED'|'REJECTED'|'RETRY'|'UNCERTAIN';message:string;duplicate?:boolean;warnings?:boolean};
export function clearedQr(encoded:string):string|null {
 try{const invoice=new XMLParser({removeNSPrefix:true,parseTagValue:false,processEntities:false}).parse(Buffer.from(encoded,'base64').toString('utf8')).Invoice;
  const refs=invoice?.AdditionalDocumentReference,rows=Array.isArray(refs)?refs:[refs];
  const qr=rows.find(r=>r?.ID==='QR')?.Attachment?.EmbeddedDocumentBinaryObject;
  const value=typeof qr==='string'?qr:qr?.['#text'];return typeof value==='string'?value:null;
 }catch{return null;}
}
export function clearedXmlMatches(encoded:unknown,uuid:string,vat:string):boolean {
 if(typeof encoded!=='string'||encoded.length>4*1024*1024||!encoded||!/^[A-Za-z0-9+/\r\n]*={0,2}$/.test(encoded))return false;
 const xml=Buffer.from(encoded,'base64').toString('utf8');
 if(/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)return false;
 try{const i=new XMLParser({removeNSPrefix:true,parseTagValue:false,processEntities:false}).parse(xml)?.Invoice;
  return i?.UUID===uuid&&i?.AccountingSupplierParty?.Party?.PartyTaxScheme?.CompanyID===vat&&!!xml.match(/SignatureValue/);
 }catch{return false;}
}
export function classifyZatcaResponse(http:number,data:any,type:SubmissionType,uuid:string,vat:string):GatewayDecision {
 const errors=Array.isArray(data?.validationResults?.errorMessages)?data.validationResults.errorMessages:[];
 const duplicate=http===409&&type==='REPORTING'&&errors.length===1&&/duplicate[-_ ]invoice|invoice[-_ ]already[-_ ]reported/i.test(String(errors[0].code))
  &&/already reported successfully|already reported|previously reported/i.test(String(errors[0].message));
 if(duplicate)return {state:'ACCEPTED',message:'Duplicate reporting confirmed by ZATCA.',duplicate:true,warnings:true};
 if(http===429)return {state:'RETRY',message:'Gateway rate limit reached; the exact payload will retry after backoff.'};
 if(http>=500||http===408||http===409||http===303)return {state:'UNCERTAIN',message:'Gateway outcome requires review. Automatic resubmission is disabled.'};
 if((errors.length||String(data?.validationResults?.status).toUpperCase()==='ERROR')&&(data?.reportingStatus==='REPORTED'||data?.clearanceStatus==='CLEARED'))
  return {state:'UNCERTAIN',message:'Gateway returned conflicting acceptance and validation evidence. Review the original payload; do not regenerate it.'};
 if(errors.length||String(data?.validationResults?.status).toUpperCase()==='ERROR'||http===400||http===401||http===403||http===422)
  return {state:'REJECTED',message:errors[0]?`${errors[0].code||'Validation'}: ${errors[0].message||'Invoice rejected.'}`:'Gateway rejected the request. Review credentials and validation messages.'};
 const reported=type==='REPORTING'&&data?.reportingStatus==='REPORTED';
 const cleared=type==='CLEARANCE'&&(data?.clearanceStatus==='CLEARED'||http===208)&&clearedXmlMatches(data?.clearedInvoice,uuid,vat);
 if(([200,202,208].includes(http))&&(reported||cleared))return {state:'ACCEPTED',message:type==='CLEARANCE'?'Invoice cleared.':'Invoice reported.',duplicate:http===208,warnings:http===202||!!data?.validationResults?.warningMessages?.length};
 return {state:'UNCERTAIN',message:'No verified acceptance status/artifact was returned. HTTP success alone is not acceptance.'};
}
export function retryDelay(attempt:number,retryAfter:string|null,now=Date.now()):number {
 const seconds=retryAfter&&/^\d+$/.test(retryAfter)?Number(retryAfter):retryAfter?Math.ceil((Date.parse(retryAfter)-now)/1000):0;
 return Math.min(3600,Math.max(5,Number.isFinite(seconds)?seconds:0,15*2**Math.min(8,attempt-1)));
}
