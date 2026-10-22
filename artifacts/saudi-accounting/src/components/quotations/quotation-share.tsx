import {useState,useEffect} from 'react';
import {useGetCustomer,getGetCustomerQueryKey,type Quotation} from '@workspace/api-client-react';
import {Button,useTranslation} from '@/lib/utils';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Mail,Printer,Send} from 'lucide-react';

export function QuotationShare({org,quotation,busy,onMarkSent}:{org:string;quotation:Quotation;busy:boolean;onMarkSent:()=>Promise<void>}){
 const {t}=useTranslation();
 const [open,setOpen]=useState(false),[recipient,setRecipient]=useState(''),[edited,setEdited]=useState(false),[composed,setComposed]=useState(false);
 const customer=useGetCustomer(org,quotation.customerId,{query:{queryKey:getGetCustomerQueryKey(org,quotation.customerId),enabled:open&&!!org,staleTime:0}});
 useEffect(()=>{if(open&&!edited)setRecipient(customer.data?.primaryEmail||'');},[open,edited,customer.data?.primaryEmail]);
 const subject=`Quotation ${quotation.quotationNumber}`;
 const message=[`Hello ${quotation.customerName||'Customer'},`,'',`Please find quotation ${quotation.quotationNumber} below.`,
  ...(quotation.items||[]).map(item=>`${item.description} | Qty: ${item.quantity} | Unit price: ${item.unitPrice} ${quotation.currency}`),
  '',`Total: ${quotation.totalAmount} ${quotation.currency}`,'Please see the attached quotation PDF for full pricing and terms.'].join('\n');
 return <><Button variant="primary" className="gap-2" onClick={()=>{setEdited(false);setComposed(false);setOpen(true);}}><Send size={16}/>{t('Share quotation','مشاركة عرض السعر')}</Button>
  <Dialog open={open} onOpenChange={value=>{if(!busy)setOpen(value);}}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>{t('Send quotation to customer','إرسال عرض السعر إلى العميل')}</DialogTitle><DialogDescription>{t('Open an email draft addressed to your customer. Attach the PDF and send it from your email app.','افتح مسودة بريد للعميل، وأرفق ملف PDF ثم أرسلها من تطبيق البريد.')}</DialogDescription></DialogHeader>
   <form className="space-y-4" onSubmit={e=>{e.preventDefault();window.location.href=`mailto:${encodeURIComponent(recipient.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;setComposed(true);}}>
    <label className="block space-y-2 text-sm font-medium"><span>{t('Customer email','بريد العميل')}</span><input autoFocus type="email" required maxLength={254} className="field w-full" value={recipient} onChange={e=>{setEdited(true);setRecipient(e.target.value);}} placeholder="customer@example.com"/></label>
    {customer.isError&&<p role="alert" className="text-sm text-destructive">{t('Customer email could not be loaded. Enter the recipient email above.','تعذر تحميل البريد. أدخل بريد المستلم أعلاه.')}</p>}
    <p className="text-xs text-muted-foreground">{t('Save the PDF first. Opening an email draft does not send it or change the quotation status.','احفظ PDF أولاً. فتح المسودة لا يرسل البريد ولا يغير حالة العرض.')}</p>
    {composed&&<p role="status" className="rounded-lg bg-muted p-3 text-sm">{t('Your configured email app should open. After sending, mark the quotation as sent below.','سيفتح تطبيق البريد المهيأ. بعد الإرسال، حدّث حالة العرض أدناه.')}</p>}
    <div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" className="gap-2" onClick={()=>{setOpen(false);setTimeout(()=>window.print(),200);}}><Printer size={15}/>{t('Print / Save PDF','طباعة / حفظ PDF')}</Button><Button type="submit" className="gap-2" disabled={busy}><Mail size={15}/>{t('Open email draft','فتح مسودة البريد')}</Button></div>
   </form>
   {quotation.status==='DRAFT'&&<div className="border-t border-border pt-4"><p className="mb-2 text-xs text-muted-foreground">{t('Already shared by email or another channel?','هل أرسلت العرض بالفعل بالبريد أو بطريقة أخرى؟')}</p><Button variant="secondary" disabled={busy} onClick={()=>void onMarkSent()}>{busy?t('Updating…','جارٍ التحديث…'):t('Mark as sent','تحديد كمرسل')}</Button></div>}
  </DialogContent></Dialog>
 </>;
}
