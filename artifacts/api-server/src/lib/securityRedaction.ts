export function redactSecurityFields(value:unknown,depth=0):unknown{
 if(depth>12)return '[REDACTED]';
 if(Array.isArray(value))return value.map(v=>redactSecurityFields(v,depth+1));
 if(value&&typeof value==='object'){
  const result:Record<string,unknown>={};
  for(const [key,item] of Object.entries(value)){
   result[key]=/(?:secret|password|token|private.?key|credential|signed.?xml|csr|pem|authorization|cookie)/i.test(key)?'[REDACTED]':redactSecurityFields(item,depth+1);
  }return result;
 }return value;
}
