import { useState } from 'react';
import { useLocation } from 'wouter';
import { useTranslation, Button, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { 
  useGetCurrentSession, 
  useGetCustomer, 
  useGetSupplier,
  useAddPartyRole,
  useUpdatePartyStatus,
  useListInvoices,
  useListPurchaseBills,
  useListQuotations,
  getListInvoicesQueryKey,
  getListQuotationsQueryKey,
  getListPurchaseBillsQueryKey,
  getGetCustomerQueryKey,
  getGetSupplierQueryKey,
  getGetCustomersQueryKey,
  getGetSuppliersQueryKey,
  customFetch
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { 
  ArrowLeft, ArrowRight, Building2, User, MoreVertical, MoreHorizontal, Edit, Phone, Mail, MapPin, Power, Trash2,
  TrendingUp, Clock, AlertCircle, Plus, Receipt, FileText, Info, CheckCircle2, ChevronDown, ChevronUp, ExternalLink,
  LayoutDashboard, Users, FolderArchive, Wallet, ArrowLeftRight
} from 'lucide-react';
import { OverviewTab } from './tabs/overview-tab';
import { ContactsTab } from './tabs/contacts-tab';
import { AddressesTab } from './tabs/addresses-tab';
import { ActivityTab } from './tabs/activity-tab';
import { DocumentsTab } from './tabs/documents-tab';
import { PartyEditSheet } from './party-edit-sheet';

export function PartyProfile({ role, id }: { role: 'customer' | 'supplier'; id: string }) {
  const { t, isRtl } = useTranslation();
  const queryClient=useQueryClient();
  const [location, setLocation] = useLocation();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization?.id || '';
  
  const [editOpen, setEditOpen] = useState(false);
  const [showBalanceExplainer, setShowBalanceExplainer] = useState(true);

  const isCustomer = role === 'customer';
  
  const { data: customerData, isLoading: custLoading } = useGetCustomer(orgId, id, {
    query: { staleTime:0, refetchOnMount:'always', refetchOnWindowFocus:true, enabled: Boolean(orgId) && isCustomer, queryKey: getGetCustomerQueryKey(orgId, id) }
  });
  
  const { data: supplierData, isLoading: suppLoading } = useGetSupplier(orgId, id, {
    query: { staleTime:0, refetchOnMount:'always', refetchOnWindowFocus:true, enabled: Boolean(orgId) && !isCustomer, queryKey: getGetSupplierQueryKey(orgId, id) }
  });

  // Fetch Invoices, Quotations, and Bills for calculations & live transaction list
  const invoiceParams = { pageSize: 200 } as any;
  const quotationParams = { pageSize: 200 } as any;
  const billParams = { pageSize: 200 } as any;

  const { data: invoicesData } = useListInvoices(orgId, invoiceParams, {
    query: { staleTime:0, refetchOnMount:'always', refetchOnWindowFocus:true, enabled: Boolean(orgId) && isCustomer, queryKey: getListInvoicesQueryKey(orgId, invoiceParams) }
  });
  const { data: quotationsData } = useListQuotations(orgId, quotationParams, {
    query: { staleTime:0, refetchOnMount:'always', refetchOnWindowFocus:true, enabled: Boolean(orgId) && isCustomer, queryKey: getListQuotationsQueryKey(orgId, quotationParams) }
  });
  const { data: billsData } = useListPurchaseBills(orgId, billParams, {
    query: { staleTime:0, refetchOnMount:'always', refetchOnWindowFocus:true, enabled: Boolean(orgId) && !isCustomer, queryKey: getListPurchaseBillsQueryKey(orgId, billParams) }
  });

  const addRole = useAddPartyRole();
  const updateStatus = useUpdatePartyStatus();

  const rawData = isCustomer ? customerData : supplierData;
  const data = rawData;
  const isLoading = (isCustomer ? custLoading : suppLoading) && !data;

  if (isLoading) {
    return (
      <div className="space-y-6 fade-up">
        <div className="flex items-center gap-4">
          <div className="shimmer h-10 w-10 rounded-xl" />
          <div className="space-y-2"><div className="shimmer h-6 w-48 rounded" /><div className="shimmer h-4 w-24 rounded" /></div>
        </div>
        <div className="shimmer h-32 w-full rounded-2xl" />
        <div className="shimmer h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-12 text-center">
        <h2 className="text-xl font-bold">{t('Not Found', 'غير موجود')}</h2>
        <p className="text-muted-foreground mt-2">{t('This record may have been deleted or you do not have permission to view it.', 'قد يكون هذا السجل محذوفاً أو لا تملك صلاحية لعرضه.')}</p>
        <Button className="mt-6" onClick={() => setLocation(`/finance/${role}s`)}>{t('Go back', 'العودة')}</Button>
      </div>
    );
  }

  const roleLabels = data.roles.map(r => r.role);
  const isAlsoOpposite = isCustomer ? roleLabels.includes('supplier') : roleLabels.includes('customer');

  const partyInvoices = (invoicesData?.items || []).filter((inv: any) => {
    const invCustId = String(inv.customerId || inv.customer?.id || '').toLowerCase();
    const invCustName = (inv.customerName || inv.customer?.displayName || '').toLowerCase().trim();
    const profileId = String(id || '').toLowerCase();
    const profileName = (data?.displayName || '').toLowerCase().trim();
    return invCustId === profileId;
  });

  const partyQuotations = (quotationsData?.items || []).filter((q: any) => {
    const qCustId = String(q.customerId || q.customer?.id || '').toLowerCase();
    const qCustName = (q.customerName || q.customer?.displayName || '').toLowerCase().trim();
    const profileId = String(id || '').toLowerCase();
    const profileName = (data?.displayName || '').toLowerCase().trim();
    return (qCustId && qCustId === profileId) || (qCustName && profileName && (qCustName.includes(profileName) || profileName.includes(qCustName)));
  });

  const partyBills = (billsData?.items || []).filter((b: any) => {
    const suppId = String(b.supplierId || b.supplier?.id || '').toLowerCase();
    const suppName = (b.supplierName || b.supplier?.displayName || '').toLowerCase().trim();
    const profileId = String(id || '').toLowerCase();
    const profileName = (data?.displayName || '').toLowerCase().trim();
    return suppId === profileId;
  });

  // Live Calculated Financial Metrics
  const totalSales = partyInvoices.reduce((sum: number, inv: any) => sum + (parseFloat(inv.totalAmount || '0') || 0), 0);
  const unpaidSalesCalc = partyInvoices.reduce((sum: number, inv: any) => {
    if (['PAID','CANCELLED','DRAFT'].includes(inv.status)) return sum;
    const paid = parseFloat(inv.amountPaid || inv.paidAmount || '0') || 0;
    const total = parseFloat(inv.totalAmount || '0') || 0;
    return sum + Math.max(0, total - paid);
  }, 0);
  const outstandingBalance = unpaidSalesCalc;

  const overdueBalance = partyInvoices.reduce((sum: number, inv: any) => {
    if (['PAID','CANCELLED','DRAFT'].includes(inv.status)) return sum;
    const isPastDue = inv.dueDate ? new Date(inv.dueDate) < new Date() : false;
    if (inv.status === 'OVERDUE' || isPastDue) {
      const paid = parseFloat(inv.amountPaid || inv.paidAmount || '0') || 0;
      const total = parseFloat(inv.totalAmount || '0') || 0;
      return sum + Math.max(0, total - paid);
    }
    return sum;
  }, 0);

  const totalPurchases = partyBills.reduce((sum: number, b: any) => sum + (parseFloat(b.totalAmount || '0') || 0), 0);
  const unpaidPurchasesCalc = partyBills.reduce((sum: number, b: any) => {
    if (['PAID','CANCELLED','DRAFT'].includes(b.status)) return sum;
    const paid = parseFloat(b.amountPaid || b.paidAmount || '0') || 0;
    const total = parseFloat(b.totalAmount || '0') || 0;
    return sum + Math.max(0, total - paid);
  }, 0);
  const payableBalance = unpaidPurchasesCalc;

  const supplierOverdue = partyBills.reduce((sum: number, b: any) => {
    if (['PAID','CANCELLED','DRAFT'].includes(b.status)) return sum;
    const isPastDue = b.dueDate ? new Date(b.dueDate) < new Date() : false;
    if (b.status === 'OVERDUE' || isPastDue) {
      const paid = parseFloat(b.amountPaid || b.paidAmount || '0') || 0;
      const total = parseFloat(b.totalAmount || '0') || 0;
      return sum + Math.max(0, total - paid);
    }
    return sum;
  }, 0);

  const handleAddOppositeRole = () => {
    addRole.mutate({
      organizationId: orgId,
      partyId: id,
      role: isCustomer ? 'supplier' : 'customer',
      data: {
        paymentTerms: null,
        creditLimit: null,
        taxTreatment: null
      }
    }, {
      onSuccess: () => {
        showAlert.success(
          isCustomer ? t('Added as Supplier!', 'تمت الإضافة كمورد!') : t('Added as Customer!', 'تمت الإضافة كعميل!'),
          t('Profile now has dual Customer and Supplier roles.', 'الطرف الآن يملك صفة عميل ومورد معاً.')
        );
        queryClient.invalidateQueries({ queryKey: getGetCustomerQueryKey(orgId, id) });
        queryClient.invalidateQueries({ queryKey: getGetSupplierQueryKey(orgId, id) });
        const oppositeRoute = isCustomer ? 'suppliers' : 'customers';
        setLocation(`/finance/${oppositeRoute}/${id}`);
      }
    });
  };

  const handleToggleStatus = async () => {
    if(updateStatus.isPending)return;
    const isCurrentlyActive = data.status === 'active';
    const nextStatus = isCurrentlyActive ? 'inactive' : 'active';
    const actionText = isCurrentlyActive ? t('Deactivate', 'إلغاء تنشيط') : t('Activate', 'تنشيط');

    const confirmed = await showAlert.confirm(
      t(`${actionText} ${data.displayName}?`, `هل تريد ${actionText} ${data.displayName}؟`),
      isCurrentlyActive 
        ? t('Deactivating will hide this profile from active select lists.', 'إلغاء التنشيط سيخفي هذا السجل من القوائم النشطة.')
        : t('Activating will restore this profile to active lists.', 'تنشيط الملف سيعيده إلى القوائم النشطة.'),
      t(`Yes, ${actionText}`, `نعم، ${actionText}`),
      t('Cancel', 'إلغاء')
    );

    if (!confirmed) return;

    updateStatus.mutate({
      organizationId: orgId,
      partyId: id,
      data: { status: nextStatus }
    }, {
      onSuccess: async updated => {
        await Promise.all([
          queryClient.cancelQueries({queryKey:getGetCustomerQueryKey(orgId,id)}),
          queryClient.cancelQueries({queryKey:getGetSupplierQueryKey(orgId,id)})
        ]);
        queryClient.setQueriesData({queryKey:getGetCustomerQueryKey(orgId,id)},(old:any)=>old?{...old,...updated}:old);
        queryClient.setQueriesData({queryKey:getGetSupplierQueryKey(orgId,id)},(old:any)=>old?{...old,...updated}:old);
        showAlert.success(nextStatus==='active'?t('Profile activated','تم تفعيل الملف'):t('Profile deactivated','تم إلغاء تفعيل الملف'),t(data.displayName+' is now '+nextStatus+'.',data.displayName+(nextStatus==='active'?' نشط الآن.':' غير نشط الآن.')));
        queryClient.invalidateQueries({ queryKey: getGetCustomerQueryKey(orgId, id) });
        queryClient.invalidateQueries({ queryKey: getGetSupplierQueryKey(orgId, id) });
        queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey(orgId) });
        queryClient.invalidateQueries({ queryKey: getGetSuppliersQueryKey(orgId) });
      },
      onError: error=>showAlert.error(t('Status update failed','تعذر تحديث الحالة'),getErrorMessage(error))
    });
  };

  const handleDeleteParty = async () => {
    if (!orgId) return;
    const confirmed = await showAlert.confirm(
      t(`Delete ${isCustomer ? 'Customer' : 'Supplier'}?`, `حذف ${isCustomer ? 'العميل' : 'المورد'}؟`),
      t(`Are you sure you want to delete ${data.displayName}? This action cannot be undone.`, `هل أنت تأكد من رغبتك في حذف ${data.displayName}؟ لا يمكن التراجع عن هذا الإجراء.`),
      t('Yes, Delete', 'نعم، حذف'),
      t('Cancel', 'إلغاء')
    );

    if (!confirmed) return;

    try {
      const rolePlural = isCustomer ? 'customers' : 'suppliers';
      await customFetch(`/api/organizations/${orgId}/${rolePlural}/${id}`, {
        method: 'DELETE'
      });

      if (isCustomer) {
        queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey(orgId) });
      } else {
        queryClient.invalidateQueries({ queryKey: getGetSuppliersQueryKey(orgId) });
      }

      showAlert.success(
        t('Deleted Successfully!', 'تم الحذف بنجاح!'),
        t(`${data.displayName} has been removed.`, `تم إزالة ${data.displayName}.`)
      );

      setLocation(`/finance/${role}s`);
    } catch (err: any) {
      showAlert.error(
        t('Delete Failed', 'فشل الحذف'),
        getErrorMessage(err, t('Could not delete record.', 'تعذر حذف السجل.'))
      );
    }
  };

  return (
    <div className="space-y-3.5 fade-up pb-8">
      <button 
        onClick={() => setLocation(`/finance/${role}s`)} 
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
      >
        {isRtl ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
        <span>{isCustomer ? t('Back to Customers', 'العودة للعملاء') : t('Back to Suppliers', 'العودة للموردين')}</span>
      </button>

      {/* Clean Profile Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border p-4 px-5 rounded-xl shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
            {data.partyType?.toLowerCase() === 'individual' ? <User size={24} className="shrink-0" /> : <Building2 size={24} className="shrink-0" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold tracking-tight text-foreground">{data.displayName}</h1>
              <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${data.status === 'active' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' : 'bg-muted text-muted-foreground border-border'}`}>
                {data.status === 'active' ? t('Active', 'نشط') : t('Inactive', 'غير نشط')}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground flex-wrap">
              <span className="font-mono">{data.partyNumber}</span>
              <span>•</span>
              <span className="font-semibold text-foreground">{isCustomer ? t('Customer', 'عميل') : t('Supplier', 'مورد')}</span>
              {data.city && (
                <>
                  <span>•</span>
                  <span>{data.city}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
          {isCustomer ? (
            <button 
              type="button"
              onClick={() => setLocation(`/finance/invoices?new=1&customerId=${id}`)}
              className="h-8.5 px-3.5 rounded-lg btn-primary shadow-xs hover:shadow-sm transition-all text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <Plus size={15} className="shrink-0" />
              <span>{t('New Invoice', 'فاتورة جديدة')}</span>
            </button>
          ) : (
            <button 
              type="button"
              onClick={() => setLocation(`/finance/bills?new=1&supplierId=${id}`)}
              className="h-8.5 px-3.5 rounded-lg btn-primary shadow-xs hover:shadow-sm transition-all text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <Plus size={15} className="shrink-0" />
              <span>{t('Record Bill', 'إضافة فاتورة شراء')}</span>
            </button>
          )}

          <button 
            type="button"
            onClick={() => setEditOpen(true)} 
            className="h-8.5 px-3 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5 shadow-xs"
          >
            <Edit size={14} className="text-muted-foreground shrink-0" />
            <span>{t('Edit', 'تعديل')}</span>
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button 
                type="button"
                className="h-8.5 w-8.5 p-0 rounded-lg border border-border bg-card hover:bg-muted text-foreground cursor-pointer shrink-0 flex items-center justify-center shadow-xs transition-colors"
                title={t('More Options', 'خيارات إضافية')}
                aria-label={t('More Options', 'خيارات إضافية')}
              >
                <MoreVertical size={16} className="text-foreground shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align={isRtl ? "start" : "end"} className="w-52 p-1.5 rounded-xl shadow-xl border border-border bg-card z-50">
              {!isAlsoOpposite && (
                <DropdownMenuItem onClick={handleAddOppositeRole} className="cursor-pointer flex items-center gap-2.5 text-xs font-semibold py-2 px-2.5 rounded-lg hover:bg-muted">
                  <ArrowLeftRight size={15} className="text-primary shrink-0" />
                  <span>{isCustomer ? t('Add as Supplier', 'إضافة كمورد') : t('Add as Customer', 'إضافة كعميل')}</span>
                </DropdownMenuItem>
              )}
              {isAlsoOpposite && (
                <DropdownMenuItem onClick={() => setLocation(`/finance/${isCustomer ? 'suppliers' : 'customers'}/${id}`)} className="cursor-pointer flex items-center gap-2.5 text-xs font-semibold py-2 px-2.5 rounded-lg hover:bg-muted">
                  <ExternalLink size={15} className="text-primary shrink-0" />
                  <span>{isCustomer ? t('View Supplier Profile', 'عرض ملف المورد') : t('View Customer Profile', 'عرض ملف العميل')}</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem 
                onClick={handleToggleStatus}
                disabled={updateStatus.isPending}
                className={cn(
                  "cursor-pointer flex items-center gap-2.5 text-xs font-semibold py-2 px-2.5 rounded-lg",
                  data.status === 'active' 
                    ? "text-muted-foreground hover:text-foreground hover:bg-muted" 
                    : "text-emerald-600 focus:text-emerald-600 focus:bg-emerald-500/10"
                )}
              >
                <Power size={15} className="shrink-0" />
                <span>{data.status === 'active' ? t('Deactivate', 'إلغاء التنشيط') : t('Activate', 'تنشيط')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={handleDeleteParty}
                className="cursor-pointer flex items-center gap-2.5 text-xs font-semibold py-2 px-2.5 rounded-lg text-destructive hover:bg-destructive/10 focus:text-destructive focus:bg-destructive/10"
              >
                <Trash2 size={15} className="shrink-0" />
                <span>{t('Delete Record', 'حذف السجل')}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Clean KPI Financial Summary Cards (No filler text, compact spacing, cursor-pointer) */}
      <div className="grid gap-3 md:grid-cols-3">
        {/* Card 1: Total Sales / Purchases */}
        <div className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-primary/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              {isCustomer ? t('Total Sales', 'إجمالي المبيعات') : t('Total Purchases', 'إجمالي المشتريات')}
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-foreground font-mono mt-1">
            SAR {(isCustomer ? totalSales : totalPurchases).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        {/* Card 2: Outstanding / Payable Balance */}
        <div className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-blue-500/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              {isCustomer ? t('Outstanding Balance', 'الرصيد القائم') : t('Payable Balance', 'الرصيد المستحق')}
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 font-mono mt-1">
            SAR {(isCustomer ? outstandingBalance : payableBalance).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        {/* Card 3: Overdue Balance */}
        <div className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-rose-500/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              {t('Overdue Balance', 'المبالغ المتأخرة')}
            </span>
            <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertCircle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className={`text-2xl font-bold font-mono mt-1 ${(isCustomer ? overdueBalance : supplierOverdue) > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'}`}>
            SAR {(isCustomer ? overdueBalance : supplierOverdue).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Clean Tabs Navigation with proper bottom spacing */}
      <Tabs defaultValue="overview" className="w-full space-y-3.5">
        <div className="bg-card border border-border p-1 rounded-xl shadow-xs overflow-x-auto">
          <TabsList className="bg-transparent h-9 p-0 space-x-1 rtl:space-x-reverse border-0 overflow-x-auto overflow-y-hidden flex-nowrap w-full justify-start rounded-none">
            <TabsTrigger 
              value="overview" 
              className="cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs flex items-center gap-1.5"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>{t('Overview', 'نظرة عامة')}</span>
            </TabsTrigger>
            <TabsTrigger 
              value="transactions" 
              className="cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs flex items-center gap-1.5"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{t('Transactions', 'العمليات')}</span>
              <span className="px-1.5 py-0.2 rounded-md text-[10px] bg-muted/60 data-[state=active]:bg-primary-foreground/20 font-mono font-bold">
                {isCustomer ? partyInvoices.length + partyQuotations.length : partyBills.length}
              </span>
            </TabsTrigger>
            <TabsTrigger 
              value="contacts" 
              className="cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{t('Contacts', 'جهات الاتصال')}</span>
              {data.contacts?.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-md text-[10px] bg-muted/60 data-[state=active]:bg-primary-foreground/20 font-mono font-bold">
                  {data.contacts.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger 
              value="addresses" 
              className="cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{t('Addresses', 'العناوين')}</span>
              {data.addresses?.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-md text-[10px] bg-muted/60 data-[state=active]:bg-primary-foreground/20 font-mono font-bold">
                  {data.addresses.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger 
              value="documents" 
              className="cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs flex items-center gap-1.5"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>{t('Documents', 'المستندات')}</span>
            </TabsTrigger>
            <TabsTrigger 
              value="activity" 
              className="cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{t('Activity', 'النشاط')}</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="mt-0 outline-none">
          <OverviewTab data={data} orgId={orgId} isCustomer={isCustomer} />
        </TabsContent>

        <TabsContent value="transactions" className="mt-0 outline-none">
          {((isCustomer && (partyInvoices.length > 0 || partyQuotations.length > 0)) || (!isCustomer && partyBills.length > 0)) ? (
            <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs space-y-4 p-5">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <h3 className="text-sm font-extrabold text-foreground flex items-center gap-2">
                  <Receipt size={18} className="text-primary" />
                  <span>{isCustomer ? t('Customer Invoices & Quotations', 'فواتير وعروض أسعار العميل') : t('Supplier Bills & Expenses', 'فواتير ومصروفات المورد')}</span>
                </h3>
                <span className="text-xs font-semibold text-muted-foreground">
                  {isCustomer ? `${partyInvoices.length} ${t('Invoices', 'فواتير')}` : `${partyBills.length} ${t('Bills', 'فواتير')}`}
                </span>
              </div>
              
              <div className="overflow-x-auto">
                <table className="w-full text-left rtl:text-right text-xs">
                  <thead className="bg-muted/40 text-muted-foreground font-bold uppercase border-b border-border tracking-wider text-[11px]">
                    <tr>
                      <th className="p-3.5">{t('Document #', 'رقم المستند')}</th>
                      <th className="p-3.5">{t('Type', 'النوع')}</th>
                      <th className="p-3.5">{t('Date', 'التاريخ')}</th>
                      <th className="p-3.5">{t('Status', 'الحالة')}</th>
                      <th className="p-3.5 text-right rtl:text-left">{t('Total Amount', 'المبلغ الإجمالي')}</th>
                      <th className="p-3.5 text-center">{t('Action', 'إجراء')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-medium">
                    {isCustomer && partyInvoices.map((inv: any) => (
                      <tr key={inv.id} className="hover:bg-primary/5 transition-colors group">
                        <td className="p-3.5 font-mono font-bold text-primary">{inv.invoiceNumber}</td>
                        <td className="p-3.5 font-semibold text-foreground">{t('Sales Invoice', 'فاتورة مبيعات')}</td>
                        <td className="p-3.5 text-muted-foreground">{inv.issueDate ? new Date(inv.issueDate).toLocaleDateString() : '-'}</td>
                        <td className="p-3.5">
                          <span className={`px-2.5 py-1 rounded-full font-bold text-[10px] inline-flex items-center gap-1 ${
                            inv.status === 'PAID' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' :
                            inv.status === 'OVERDUE' ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30' :
                            'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${inv.status === 'PAID' ? 'bg-emerald-500' : inv.status === 'OVERDUE' ? 'bg-rose-500' : 'bg-amber-500'}`} />
                            {inv.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-right rtl:text-left font-mono font-extrabold text-foreground">SAR {Number(inv.totalAmount || 0).toFixed(2)}</td>
                        <td className="p-3.5 text-center">
                          <Button variant="ghost" size="sm" onClick={() => setLocation(`/finance/invoices/${inv.id}`)} className="h-7 px-2.5 rounded-lg text-xs font-bold gap-1 hover:text-primary">
                            <span>{t('View', 'عرض')}</span>
                            <ExternalLink size={12} />
                          </Button>
                        </td>
                      </tr>
                    ))}

                    {!isCustomer && partyBills.map((b: any) => (
                      <tr key={b.id} className="hover:bg-primary/5 transition-colors group">
                        <td className="p-3.5 font-mono font-bold text-primary">{b.billNumber}</td>
                        <td className="p-3.5 font-semibold text-foreground">{t('Purchase Bill', 'فاتورة شراء')}</td>
                        <td className="p-3.5 text-muted-foreground">{(b.billDate || b.issueDate) ? new Date(b.billDate || b.issueDate).toLocaleDateString() : '-'}</td>
                        <td className="p-3.5">
                          <span className={`px-2.5 py-1 rounded-full font-bold text-[10px] inline-flex items-center gap-1 ${
                            b.status === 'PAID' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' :
                            b.status === 'OVERDUE' ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30' :
                            'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${b.status === 'PAID' ? 'bg-emerald-500' : b.status === 'OVERDUE' ? 'bg-rose-500' : 'bg-amber-500'}`} />
                            {b.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-right rtl:text-left font-mono font-extrabold text-foreground">SAR {Number(b.totalAmount || 0).toFixed(2)}</td>
                        <td className="p-3.5 text-center">
                          <Button variant="ghost" size="sm" onClick={() => setLocation(`/finance/bills/${b.id}`)} className="h-7 px-2.5 rounded-lg text-xs font-bold gap-1 hover:text-primary">
                            <span>{t('View', 'عرض')}</span>
                            <ExternalLink size={12} />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="soft-card p-12 text-center flex flex-col items-center justify-center border-dashed">
              <h3 className="text-lg font-bold mb-2">{t('No transactions yet.', 'لا توجد عمليات بعد.')}</h3>
              <p className="text-sm text-muted-foreground max-w-sm mb-6">
                {isCustomer 
                  ? t('Quotations, invoices, and payments will appear here once created.', 'ستظهر عروض الأسعار، الفواتير، والمدفوعات هنا عند إنشائها.')
                  : t('Purchase bills and expenses will appear here once created.', 'ستظهر فواتير المشتريات والمصروفات هنا عند إنشائها.')}
              </p>
              {isCustomer ? (
                <Button onClick={() => setLocation('/finance/invoices?new=1')} className="btn-primary rounded-xl text-xs font-bold gap-2">
                  <Plus size={16} />
                  <span>{t('Create First Invoice', 'إنشاء أول فاتورة مبيعات')}</span>
                </Button>
              ) : (
                <Button onClick={() => setLocation(`/finance/bills?new=1&supplierId=${id}`)} className="btn-primary rounded-xl text-xs font-bold gap-2">
                  <Plus size={16} />
                  <span>{t('Record First Bill', 'إضافة أول فاتورة شراء')}</span>
                </Button>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="contacts" className="mt-0 outline-none">
          <ContactsTab partyId={id} orgId={orgId} contacts={data.contacts} />
        </TabsContent>
        <TabsContent value="addresses" className="mt-0 outline-none">
          <AddressesTab partyId={id} orgId={orgId} addresses={data.addresses} />
        </TabsContent>
        <TabsContent value="documents" className="mt-0 outline-none">
          <DocumentsTab partyId={id} orgId={orgId} />
        </TabsContent>
        <TabsContent value="activity" className="mt-0 outline-none">
          <ActivityTab partyId={id} orgId={orgId} />
        </TabsContent>
      </Tabs>

      {/* Edit Party Sheet */}
      <PartyEditSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        role={role}
        orgId={orgId}
        partyData={data}
      />
    </div>
  );
}

