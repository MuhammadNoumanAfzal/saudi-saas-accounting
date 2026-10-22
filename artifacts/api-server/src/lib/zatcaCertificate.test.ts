import {afterAll,beforeAll,describe,it,expect,vi} from 'vitest';
import {generateKeyPairSync,X509Certificate} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectSubmissionCertificate} from './zatcaCertificate';
vi.mock('./zatcaGateway',()=>({decryptSecret:(text:string)=>text}));
const vat='399999999900003';
let dir:string,token:string,key:string;
beforeAll(()=>{
 dir=mkdtempSync(join(tmpdir(),'zatca-certificate-test-'));
 key=generateKeyPairSync('ec',{namedCurve:'secp256k1',privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}}).privateKey;
 writeFileSync(join(dir,'key.pem'),key);
 const binary=process.env.OPENSSL_PATH||(existsSync('C:/Program Files/Git/usr/bin/openssl.exe')?'C:/Program Files/Git/usr/bin/openssl.exe':'openssl');
 const result=spawnSync(binary,['req','-x509','-new','-key',join(dir,'key.pem'),'-out',join(dir,'cert.pem'),'-days','1','-subj','/CN=Test/UID='+vat],{encoding:'utf8',windowsHide:true});
 if(result.status!==0)throw new Error('Test certificate generation requires OpenSSL.');
 token=readFileSync(join(dir,'cert.pem'),'utf8');
 vi.stubEnv('ZATCA_PRIVATE_KEY_PEM',key);vi.stubEnv('ZATCA_PRIVATE_KEY_REF','');
});
afterAll(()=>{vi.unstubAllEnvs();if(dir)rmSync(dir,{recursive:true,force:true});});
const credential=()=>({vat_number:vat,binary_security_token_encrypted:token,secret_encrypted:'test-secret'});
describe('Authentication certificate compatibility',()=>{
 it('verifies actual certificate UID, validity and secp256k1 key',()=>expect(inspectSubmissionCertificate(credential(),vat)).toMatch(/^[A-F0-9:]+$/));
 it('verifies PEM, base64 DER, base64 PEM and gateway double-base64 certificate tokens consistently',()=>{
  const expected=inspectSubmissionCertificate(credential(),vat);
  const der=new X509Certificate(token).raw.toString('base64');
  for(const encoded of [der,Buffer.from(token).toString('base64'),Buffer.from(der).toString('base64')]){
   expect(inspectSubmissionCertificate({...credential(),binary_security_token_encrypted:encoded},vat)).toBe(expected);
  }
 });
 it('supports the existing onboarding reference for an inline key, without accepting another device reference',()=>{
  expect(inspectSubmissionCertificate({...credential(),private_key_ref:'ZATCA_PRIVATE_KEY_PEM'},vat)).toMatch(/^[A-F0-9:]+$/);
  expect(()=>inspectSubmissionCertificate({...credential(),private_key_ref:'another-device.pem'},vat)).toThrow('different signing');
 });
 it('rejects mismatched VAT metadata',()=>expect(()=>inspectSubmissionCertificate(credential(),'310998877600003')).toThrow('VAT'));
 it('does not trust metadata when the certificate UID differs',()=>expect(()=>inspectSubmissionCertificate({...credential(),vat_number:'310998877600003'},'310998877600003')).toThrow('UID'));
 it('rejects expired stored credentials and malformed certificates',()=>{
  expect(()=>inspectSubmissionCertificate({...credential(),expires_at:new Date(0)},vat)).toThrow('valid');
  expect(()=>inspectSubmissionCertificate({...credential(),binary_security_token_encrypted:'invalid'},vat)).toThrow('X.509');
 });
 it('rejects another device key even when VAT matches',()=>{
  vi.stubEnv('ZATCA_PRIVATE_KEY_PEM',generateKeyPairSync('ec',{namedCurve:'secp256k1',privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}}).privateKey);
  try{expect(()=>inspectSubmissionCertificate(credential(),vat)).toThrow('does not match');}finally{vi.stubEnv('ZATCA_PRIVATE_KEY_PEM',key);}
 });
});
