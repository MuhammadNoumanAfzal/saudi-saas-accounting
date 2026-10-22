import {pool} from '@workspace/db';
import {decryptSecret} from '../src/lib/zatcaGateway';
import {X509Certificate} from 'node:crypto';
import {inspectSubmissionCertificate} from '../src/lib/zatcaCertificate';
async function main(){
 const rows=await pool.query("select environment,credential_type,status,vat_number,binary_security_token_encrypted,secret_encrypted,private_key_ref,expires_at from zatca_credentials where organization_id=(select organization_id from invoices where id=$1) and status='ACTIVE'",['76784767-e90b-4fdd-87f5-d203b6eff03e']);
 for(const c of rows.rows){let value=Buffer.from(decryptSecret(c.binary_security_token_encrypted)||'');let parsed=false;let layers=0;for(;layers<=2;layers++){try{new X509Certificate(value);parsed=true;break;}catch{}value=Buffer.from(value.toString().trim(),'base64');}let preflight='valid';try{inspectSubmissionCertificate(c,c.vat_number);}catch(e:any){preflight=e.statusCode?e.message:'Device configuration could not be verified.';}console.log(JSON.stringify({environment:c.environment,type:c.credential_type,validX509Encoding:parsed,base64Layers:parsed?layers:null,preflight}));}
}
main().catch(()=>{console.error('Certificate diagnostic failed; no secrets were printed.');process.exitCode=1;}).finally(()=>pool.end());
