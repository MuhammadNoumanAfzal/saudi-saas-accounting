export function AccountName({english,arabic,isRtl=false}:{english?:string|null;arabic?:string|null;isRtl?:boolean}){
 const en=english?.trim(),ar=arabic?.trim(),primary=(isRtl?ar:en)||(isRtl?en:ar)||'—',secondary=isRtl?en:ar;
 return <div className="min-w-0 space-y-1"><div dir="auto" className="break-words [overflow-wrap:anywhere] text-sm font-semibold leading-5 text-foreground">{primary}</div>{secondary&&secondary!==primary&&<div dir="auto" className="break-words text-xs leading-5 text-muted-foreground">{secondary}</div>}</div>;
}
