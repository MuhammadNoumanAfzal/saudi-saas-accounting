import {useEffect,type FormEvent} from 'react';
import {useQuery} from '@tanstack/react-query';
import {customFetch} from '@workspace/api-client-react';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from '@/components/ui/dialog';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from '@/components/ui/select';
import {Button,useTranslation} from '@/lib/utils';
import {getErrorMessage} from '@/lib/form-errors';
import {CreditCard,Loader2} from 'lucide-react';
type Bank={id:string;accountCode:string;name:string;currency?:string;status?:string};
type Props={open:boolean;onOpenChange:(value:boolean)=>void;org:string;branch?:string;direction:'receipt'|'payment';document:string;currency:string;amount:string;onAmount:(value:string)=>void;reference:string;onReference:(value:string)=>void;date:string;onDate:(value:string)=>void;account:string;onAccount:(value:string)=>void;busy:boolean;error?:string;onSubmit:(event:FormEvent)=>void};
export function PaymentDialog(p:Props){
 const {t}=useTranslation(),receipt=p.direction==='receipt';
 const banks=useQuery({queryKey:['payment-bank-accounts',p.org,p.branch],enabled:p.open&&!!p.org,staleTime:0,refetchOnMount:'always',retry:false,
  queryFn:({signal})=>customFetch<{accounts:Bank[]}>(`/api/organizations/${p.org}/banking/accounts`,{signal,responseType:'json',headers:p.branch?{'X-Branch-Id':p.branch}:{}})});
 const accounts=(banks.data?.accounts||[]).filter(a=>(a.status||'ACTIVE').toUpperCase()==='ACTIVE'&&(a.currency||'SAR')===p.currency);
 const validAccount=accounts.some(a=>a.accountCode===p.account);
 useEffect(()=>{if(p.open&&!banks.isFetching&&!banks.isError&&!validAccount&&accounts[0])p.onAccount(accounts[0].accountCode);},[p.open,banks.data,banks.isFetching,banks.isError,validAccount,p.onAccount]);
 const field='mt-2 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60';
 const valid=validAccount&&!banks.isFetching&&!banks.isError&&Number(p.amount)>0&&!!p.date;
 return <Dialog open={p.open} onOpenChange={value=>{if(!p.busy)p.onOpenChange(value);}}><DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl p-0 sm:max-w-lg print:hidden"><div className="border-b border-border bg-muted/30 px-6 py-5"><DialogHeader><div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><CreditCard size={21}/></div><DialogTitle>{receipt?t('Record customer payment','تسجيل سداد العميل'):t('Record supplier payment','تسجيل سداد المورد')}</DialogTitle><DialogDescription>{receipt?t('Record the amount received against this invoice.','سجل المبلغ المقبوض لهذه الفاتورة.'):t('Record the amount paid against this bill.','سجل المبلغ المدفوع لهذه الفاتورة.')}</DialogDescription></DialogHeader></div>
  <form className="space-y-5 p-6" onSubmit={event=>{if(!valid||p.busy){event.preventDefault();return;}p.onSubmit(event);}}>
   <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/20 px-4 py-3"><span className="break-all font-mono text-sm font-semibold">{p.document}</span><span className="shrink-0 rounded-md bg-background px-2 py-1 text-xs font-semibold">{p.currency}</span></div>
   <fieldset disabled={p.busy} className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">{t('Payment amount','مبلغ السداد')}<input autoFocus required type="number" min="0.01" step="0.01" inputMode="decimal" value={p.amount} onChange={e=>p.onAmount(e.target.value)} className={field}/></label><label className="text-sm font-medium">{t('Payment date','تاريخ السداد')}<input required type="date" value={p.date} onChange={e=>p.onDate(e.target.value)} className={field}/></label></div>
   <div className="space-y-2"><label id="payment-bank-label" className="text-sm font-medium">{receipt?t('Deposit into account','الإيداع في الحساب'):t('Pay from account','الدفع من الحساب')}</label><Select value={validAccount?p.account:''} onValueChange={p.onAccount} disabled={p.busy||banks.isFetching||banks.isError}><SelectTrigger aria-labelledby="payment-bank-label" className="h-auto min-h-11 rounded-xl bg-background text-start [&>span]:line-clamp-none [&>span]:whitespace-normal"><SelectValue placeholder={banks.isFetching?t('Loading accounts…','جارٍ تحميل الحسابات…'):t('Select bank or cash account','اختر حساب بنك أو نقد')}/></SelectTrigger><SelectContent className="rounded-xl">{accounts.map(a=><SelectItem key={a.id} value={a.accountCode} className="cursor-pointer py-3"><span className="break-words"><span className="font-mono text-muted-foreground">{a.accountCode}</span> — {a.name}</span></SelectItem>)}</SelectContent></Select></div>
   <label className="block text-sm font-medium">{t('Payment reference (optional)','مرجع السداد (اختياري)')}<input maxLength={100} value={p.reference} onChange={e=>p.onReference(e.target.value)} className={field} placeholder={t('Bank reference or receipt number','مرجع البنك أو رقم الإيصال')}/></label></fieldset>
   {banks.isError&&<div role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{getErrorMessage(banks.error,t('Accounts could not be loaded.','تعذر تحميل الحسابات.'))}<Button type="button" variant="ghost" onClick={()=>void banks.refetch()} disabled={banks.isFetching}>{t('Retry','إعادة المحاولة')}</Button></div>}
   {!banks.isPending&&!banks.isError&&!accounts.length&&<p role="alert" className="text-sm text-destructive">{t('No active account is available for this currency. Add one in Banking.','لا يوجد حساب نشط لهذه العملة. أضف حساباً في البنوك.')}</p>}
   {p.error&&<p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{p.error}</p>}
   <p className="text-xs leading-relaxed text-muted-foreground">{t('A partial payment keeps the remaining balance outstanding. The invoice is marked paid only when fully settled.','يبقى الرصيد المتبقي مستحقاً عند السداد الجزئي، وتصبح الفاتورة مدفوعة عند سدادها بالكامل.')}</p>
   <DialogFooter className="border-t border-border pt-4"><Button type="button" variant="secondary" disabled={p.busy} onClick={()=>p.onOpenChange(false)}>{t('Cancel','إلغاء')}</Button><Button type="submit" disabled={p.busy||!valid} className="min-w-36">{p.busy&&<Loader2 size={16} className="animate-spin"/>}{p.busy?t('Saving payment…','جارٍ حفظ السداد…'):t('Confirm payment','تأكيد السداد')}</Button></DialogFooter>
  </form>
 </DialogContent></Dialog>;
}
