export function scaledDecimal(value:unknown,scale:number):bigint {
 const text=String(value??0);
 if(!new RegExp('^-?\\d{1,18}(?:\\.\\d{1,'+scale+'})?$').test(text))throw new Error('Invalid exact invoice decimal.');
 const negative=text.startsWith('-'),[whole,fraction='']=text.replace(/^-/,'').split('.');
 return BigInt(whole+fraction.padEnd(scale,'0'))*(negative?-1n:1n);
}
export function formatDecimal(value:bigint,scale:number):string {
 const sign=value<0n?'-':'',n=value<0n?-value:value,power=10n**BigInt(scale);
 return sign+String(n/power)+'.'+String(n%power).padStart(scale,'0');
}
export const exactDecimal=(value:unknown,scale:number)=>formatDecimal(scaledDecimal(value,scale),scale);
