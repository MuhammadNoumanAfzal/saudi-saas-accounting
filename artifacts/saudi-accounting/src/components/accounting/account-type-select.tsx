import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from '@/components/ui/select';
import {useTranslation} from '@/lib/utils';
export function AccountTypeSelect({value,onChange}:{value:string;onChange:(value:string)=>void}){
 const {t}=useTranslation();
 const options=[['all',t('All account types','جميع أنواع الحسابات')],['ASSET',t('Assets','الأصول')],['LIABILITY',t('Liabilities','الالتزامات')],['EQUITY',t('Equity','حقوق الملكية')],['REVENUE',t('Revenue','الإيرادات')],['EXPENSE',t('Expenses','المصروفات')]];
 return <Select value={value||'all'} onValueChange={v=>onChange(v==='all'?'':v)}><SelectTrigger aria-label={t('Account type','نوع الحساب')} className="h-10 w-full rounded-xl bg-background text-sm sm:w-52"><SelectValue/></SelectTrigger><SelectContent className="rounded-xl">{options.map(([value,label])=><SelectItem key={value} value={value} className="cursor-pointer py-2.5">{label}</SelectItem>)}</SelectContent></Select>;
}
