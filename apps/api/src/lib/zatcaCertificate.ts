import {X509Certificate,createPrivateKey,createPublicKey} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {decryptSecret} from './zatcaGateway';
import {privateKeyFromEnv} from './zatcaSigner';
export const submissionError=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode,userMessage:message});
export function resolveCredentialPrivateKeyPem(credential:any,fallbackComplianceCredential?:any):string|undefined {
 const encrypted=credential?.metadata?.privateKeyEncrypted||fallbackComplianceCredential?.metadata?.privateKeyEncrypted;
 if(!encrypted||typeof encrypted!=='string')return undefined;
 try{
  const pem=decryptSecret(encrypted);
  return pem&&pem.includes('PRIVATE KEY')?pem:undefined;
 }catch{return undefined;}
}
export function inspectSubmissionCertificate(credential:any,vat:string,privateKeyPem?:string) {
 if(credential.vat_number!==vat||!/^3\d{13}3$/.test(vat))throw submissionError('Seller VAT and selected CSID VAT do not match.');
 const token=decryptSecret(credential.binary_security_token_encrypted),secret=decryptSecret(credential.secret_encrypted);
 if(!token||!secret)throw submissionError('The selected production CSID is incomplete.');
 let cert:X509Certificate;
 // Gateway tokens can wrap base64 DER text in another base64 layer. Authentication uses the original token.
 let encoded=Buffer.from(token.trim());
 let parsed:X509Certificate|undefined;
 for(let layer=0;layer<=2;layer++){
  try{parsed=new X509Certificate(encoded);break;}catch{}
  const value=encoded.toString('utf8').replace(/\s/g,'');
  if(layer===2||!value||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))break;
  encoded=Buffer.from(value,'base64');
 }
 if(!parsed)throw submissionError('The authentication CSID is not a valid X.509 certificate.');
 cert=parsed;
 if(Date.parse(cert.validFrom)>Date.now()||Date.parse(cert.validTo)<=Date.now()||credential.expires_at&&new Date(credential.expires_at).getTime()<=Date.now())throw submissionError('The selected CSID is not currently valid.');
 let subject=cert.subject+'\n'+(cert.subjectAltName||'');
 // OpenSSL renders the directoryName UID extension that Node does not consistently expose.
 if(!/UID\s*=\s*3\d{13}3/i.test(subject)){
  const binary=process.env.OPENSSL_PATH||(existsSync('C:/Program Files/Git/usr/bin/openssl.exe')?'C:/Program Files/Git/usr/bin/openssl.exe':'openssl');
  const rendered=spawnSync(binary,['x509','-noout','-subject','-ext','subjectAltName'],{input:cert.toString(),encoding:'utf8',timeout:3000,maxBuffer:131072,windowsHide:true});
  if(rendered.status===0)subject+='\n'+rendered.stdout;
 }
 const vats=[...subject.matchAll(/(?:UID|userId|0\.9\.2342\.19200300\.100\.1\.1)\s*=\s*(3\d{13}3)(?!\d)/gi)].map(m=>m[1]);
 if(!vats.length||vats.some(v=>v!==vat))throw submissionError('Cannot verify seller VAT against the authentication certificate UID. Check the CSID and OpenSSL runtime.');
 const key=createPrivateKey(privateKeyPem||privateKeyFromEnv()),publicKey=createPublicKey(key).export({type:'spki',format:'der'});
 if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='secp256k1'||!publicKey.equals(cert.publicKey.export({type:'spki',format:'der'})))throw submissionError('The configured signing key does not match this CSID.');
 const expectedRef=process.env.ZATCA_PRIVATE_KEY_REF||(process.env.ZATCA_PRIVATE_KEY_PEM?'ZATCA_PRIVATE_KEY_PEM':null);
 if(!privateKeyPem&&credential.private_key_ref&&credential.private_key_ref!==expectedRef)throw submissionError('This CSID references a different signing device key.');
 return cert.fingerprint256;
}
