import { PartySelect } from './party-select';
import { useState, useEffect } from 'react';
import { useTranslation, Button } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { 
  useUpdateCustomer, 
  useUpdateSupplier,
  getGetCustomerQueryKey,
  getGetSupplierQueryKey,
  getGetCustomersQueryKey,
  getGetSuppliersQueryKey
} from '@workspace/api-client-react';
import { queryClient } from '@/lib/queryClient';
import { getErrorMessage } from '@/lib/form-errors';
import { 
  ChevronDown, ChevronUp, AlertTriangle, AlertCircle, CheckCircle2, 
  Building2, User, Users, Mail, Phone, ShieldCheck, FileText, Loader2 
} from 'lucide-react';

export function PartyEditSheet({ 
  open, 
  onOpenChange, 
  role, 
  orgId, 
  partyData 
}: { 
  open: boolean; 
  onOpenChange: (open: boolean) => void; 
  role: 'customer' | 'supplier';
  orgId: string;
  partyData: any;
}) {
  const { t, isRtl } = useTranslation();
  const isCustomer = role === 'customer';

  const updateCustomer = useUpdateCustomer();
  const updateSupplier = useUpdateSupplier();

  const [type, setType] = useState<'organization' | 'individual'>('organization');
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [arabicName, setArabicName] = useState('');
  
  const [vatRegistered, setVatRegistered] = useState(false);
  const [vatNumber, setVatNumber] = useState('');
  const [crNumber, setCrNumber] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [buildingNumber, setBuildingNumber] = useState('');
  const [street, setStreet] = useState('');
  const [district, setDistrict] = useState('');
  const [province, setProvince] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [additionalNumber, setAdditionalNumber] = useState('');
  const [country, setCountry] = useState('Saudi Arabia');
  const [paymentTerms, setPaymentTerms] = useState('Net 30');
  const [creditLimit, setCreditLimit] = useState('');
  const [taxTreatment, setTaxTreatment] = useState('standard');
  
  const [showMore, setShowMore] = useState(false);
  const [legalEn, setLegalEn] = useState('');
  const [legalAr, setLegalAr] = useState('');
  const [website, setWebsite] = useState('');
  const [notes, setNotes] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Pre-fill form when partyData changes
  useEffect(() => {
    if (open && partyData) {
      setType(partyData.partyType || 'organization');
      setNameEn(partyData.businessNameEnglish || partyData.displayName || '');
      setNameAr(partyData.businessNameArabic || '');
      setFirstName(partyData.firstName || '');
      setLastName(partyData.lastName || '');
      setArabicName(partyData.arabicName || '');
      setVatRegistered(Boolean(partyData.vatRegistered || partyData.vatNumber));
      setVatNumber(partyData.vatNumber || '');
      setCrNumber(partyData.commercialRegistrationNumber || '');
      setEmail(partyData.primaryEmail || '');
      setPhone(partyData.primaryPhone || '');
      const billingAddress = partyData.addresses?.find((address: any) => address.isDefaultBilling) ?? partyData.addresses?.[0];
      const roleSettings = partyData.roles?.find((item: any) => item.role === role) ?? partyData.roles?.[0];
      setCity(partyData.city || billingAddress?.city || '');
      setBuildingNumber(billingAddress?.buildingNumber || '');
      setStreet(billingAddress?.street || '');
      setDistrict(billingAddress?.district || '');
      setProvince(billingAddress?.province || '');
      setPostalCode(billingAddress?.postalCode || '');
      setAdditionalNumber(billingAddress?.additionalNumber || '');
      setCountry(billingAddress?.country || 'Saudi Arabia');
      setPaymentTerms(roleSettings?.paymentTerms || 'Net 30');
      setCreditLimit(roleSettings?.creditLimit || '');
      setTaxTreatment(roleSettings?.taxTreatment || 'standard');
      setLegalEn(partyData.legalNameEnglish || partyData.displayName || '');
      setLegalAr(partyData.legalNameArabic || partyData.businessNameArabic || '');
      setWebsite(partyData.website || '');
      setNotes(partyData.notes || '');
      setErrors({});
    }
  }, [open, partyData, role]);

  // Live validator for specific fields
  const validateField = (field: string, val: string) => {
    const nextErrors = { ...errors };

    if (field === 'nameEn') {
      if (!val.trim()) {
        nextErrors.nameEn = t('Business Name (English) is required', 'اسم المنشأة باللغة الإنجليزية مطلوب');
      } else if (val.trim().length < 2) {
        nextErrors.nameEn = t('At least 2 characters required', 'يجب إدخال حرفين على الأقل');
      } else {
        delete nextErrors.nameEn;
      }
    }

    if (field === 'nameAr') {
      if (!val.trim()) {
        nextErrors.nameAr = t('Business Name (Arabic) is required', 'اسم المنشأة باللغة العربية مطلوب');
      } else if (val.trim().length < 2) {
        nextErrors.nameAr = t('At least 2 characters required', 'يجب إدخال حرفين على الأقل');
      } else {
        delete nextErrors.nameAr;
      }
    }

    if (field === 'email') {
      if (!val.trim()) {
        nextErrors.email = t('Email address is required', 'البريد الإلكتروني مطلوب');
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())) {
        nextErrors.email = t('Enter a valid email address (e.g. name@domain.com)', 'أدخل بريد إلكتروني صالح (مثال: name@domain.com)');
      } else {
        delete nextErrors.email;
      }
    }

    if (field === 'phone') {
      if (!val.trim()) {
        nextErrors.phone = t('Phone number is required', 'رقم الهاتف مطلوب');
      } else if (val.trim().length < 7) {
        nextErrors.phone = t('Phone must be at least 7 digits', 'رقم الهاتف يجب أن يتكون من 7 أرقام على الأقل');
      } else {
        delete nextErrors.phone;
      }
    }

    if (field === 'vatNumber') {
      const v = val.trim();
      if (vatRegistered && !v) {
        nextErrors.vatNumber = t('VAT number is required when VAT registered', 'الرقم الضريبي مطلوب');
      } else if (v && !/^3\d{13}3$/.test(v)) {
        nextErrors.vatNumber = t('Must be exactly 15 digits starting and ending with 3 (e.g. 310123456780003)', 'يجب أن يتكون من 15 رقماً يبدأ وينتهي بـ 3');
      } else {
        delete nextErrors.vatNumber;
      }
    }

    if (field === 'crNumber') {
      const c = val.trim();
      if (c && !/^\d{10}$/.test(c)) {
        nextErrors.crNumber = t('Saudi CR number must be exactly 10 digits', 'رقم السجل التجاري يجب أن يتكون من 10 أرقام بالضبط');
      } else {
        delete nextErrors.crNumber;
      }
    }

    setErrors(nextErrors);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const finalNameEn = nameEn.trim();
    const finalNameAr = nameAr.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    const newErrors: Record<string, string> = {};

    if (type === 'organization') {
      if (!finalNameEn) {
        newErrors.nameEn = t('Business Name (English) is required', 'اسم المنشأة باللغة الإنجليزية مطلوب');
      } else if (finalNameEn.length < 2) {
        newErrors.nameEn = t('At least 2 characters required', 'يجب إدخال حرفين على الأقل');
      }

      if (!finalNameAr) {
        newErrors.nameAr = t('Business Name (Arabic) is required', 'اسم المنشأة باللغة العربية مطلوب');
      } else if (finalNameAr.length < 2) {
        newErrors.nameAr = t('At least 2 characters required', 'يجب إدخال حرفين على الأقل');
      }
    } else {
      if (!firstName.trim()) {
        newErrors.firstName = t('First name is required', 'الاسم الأول مطلوب');
      } else if (firstName.trim().length < 2) {
        newErrors.firstName = t('First name must be at least 2 characters', 'الاسم الأول يجب أن يكون حرفين على الأقل');
      }

      if (!lastName.trim()) {
        newErrors.lastName = t('Last name is required', 'اسم العائلة مطلوب');
      }

      if (!arabicName.trim()) {
        newErrors.arabicName = t('Arabic Name is required', 'الاسم بالعربي مطلوب');
      }
    }

    if (!trimmedEmail) {
      newErrors.email = t('Email address is required', 'البريد الإلكتروني مطلوب');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      newErrors.email = t('Enter a valid email address (e.g. name@domain.com)', 'أدخل بريد إلكتروني صالح (مثال: name@domain.com)');
    }

    if (!trimmedPhone) {
      newErrors.phone = t('Phone number is required', 'رقم الهاتف مطلوب');
    } else if (trimmedPhone.length < 7) {
      newErrors.phone = t('Phone must be at least 7 digits', 'رقم الهاتف يجب أن يتكون من 7 أرقام على الأقل');
    }
    
    if (vatRegistered) {
      const trimmedVat = vatNumber.trim();
      if (!trimmedVat) {
        newErrors.vatNumber = t('VAT number is required when VAT registered', 'الرقم الضريبي مطلوب');
      } else if (!/^3\d{13}3$/.test(trimmedVat)) {
        newErrors.vatNumber = t('ZATCA VAT number must be 15 digits starting and ending with 3 (e.g. 310123456780003)', 'الرقم الضريبي ZATCA يجب أن يتكون من 15 رقماً يبدأ وينتهي بـ 3');
      }
    }

    if (crNumber.trim()) {
      const trimmedCr = crNumber.trim();
      if (!/^\d{10}$/.test(trimmedCr)) {
        newErrors.crNumber = t('Commercial Registration (CR) must be exactly 10 digits', 'رقم السجل التجاري يجب أن يتكون من 10 أرقام بالضبط');
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      const container = document.getElementById('edit-party-form-container');
      if (container) container.scrollTop = 0;
      return;
    }

    const previousLegalEn = partyData?.legalNameEnglish || partyData?.businessNameEnglish || partyData?.displayName || '';
    const previousLegalAr = partyData?.legalNameArabic || partyData?.businessNameArabic || '';
    const nextLegalEn = legalEn.trim() && legalEn.trim() !== previousLegalEn ? legalEn.trim() : finalNameEn;
    const nextLegalAr = legalAr.trim() && legalAr.trim() !== previousLegalAr ? legalAr.trim() : finalNameAr;

    const payload = {
      partyType: type,
      businessNameEnglish: type === 'organization' ? finalNameEn : null,
      businessNameArabic: type === 'organization' ? (finalNameAr || null) : null,
      firstName: type === 'individual' ? firstName.trim() : null,
      lastName: type === 'individual' ? (lastName.trim() || null) : null,
      arabicName: type === 'individual' ? (arabicName.trim() || null) : null,
      vatRegistered,
      vatNumber: vatRegistered ? vatNumber.trim() : null,
      commercialRegistrationNumber: crNumber.trim() || null,
      primaryEmail: email.trim() || null,
      primaryPhone: phone.trim() || null,
      city: city.trim() || null,
      billingBuildingNumber: buildingNumber.trim() || null,
      billingStreet: street.trim() || null,
      billingDistrict: district.trim() || null,
      billingProvince: province.trim() || null,
      billingPostalCode: postalCode.trim() || null,
      billingAdditionalNumber: additionalNumber.trim() || null,
      billingCountry: country.trim() || 'Saudi Arabia',
      paymentTerms: paymentTerms.trim() || null,
      creditLimit: creditLimit.trim() || null,
      taxTreatment: taxTreatment.trim() || null,
      legalNameEnglish: type === 'organization' ? (nextLegalEn || null) : null,
      legalNameArabic: type === 'organization' ? (nextLegalAr || null) : null,
      website: website.trim() || null,
      notes: notes.trim() || null
    };

    const mutation = isCustomer ? updateCustomer : updateSupplier;
    
    mutation.mutate({
      organizationId: orgId,
      partyId: partyData.id,
      data: payload as any
    }, {
      onSuccess: () => {
        if (isCustomer) {
          queryClient.invalidateQueries({ queryKey: getGetCustomerQueryKey(orgId, partyData.id) });
          queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey(orgId) });
        } else {
          queryClient.invalidateQueries({ queryKey: getGetSupplierQueryKey(orgId, partyData.id) });
          queryClient.invalidateQueries({ queryKey: getGetSuppliersQueryKey(orgId) });
        }
        showAlert.toast(
          isCustomer ? t('Customer Updated Successfully!', 'تم تحديث العميل بنجاح!') : t('Supplier Updated Successfully!', 'تم تحديث المورد بنجاح!'),
          'success'
        );
        onOpenChange(false);
      },
      onError: (err: any) => {
        setErrors({ submit: getErrorMessage(err, t('Something went wrong', 'حدث خطأ ما')) });
        const container = document.getElementById('edit-party-form-container');
        if (container) container.scrollTop = 0;
      }
    });
  };

  const isSaving = updateCustomer.isPending || updateSupplier.isPending;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* Increased width to sm:max-w-2xl md:max-w-3xl lg:max-w-4xl so no excessive vertical scrolling happens */}
      <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-2xl md:max-w-3xl lg:max-w-4xl p-0 flex flex-col bg-background">
        
        {/* Clean Header with Icon Badge */}
        <SheetHeader className="p-4 px-6 border-b border-border bg-card/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
              {isCustomer ? <Users className="w-5 h-5" /> : <Building2 className="w-5 h-5" />}
            </div>
            <div>
              <SheetTitle className="text-lg font-bold tracking-tight text-foreground">
                {isCustomer ? t('Edit Customer', 'تعديل بيانات العميل') : t('Edit Supplier', 'تعديل بيانات المورد')}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                {isCustomer 
                  ? t('Update customer profile, ZATCA tax settings and contact details.', 'تحديث ملف العميل وإعدادات الضريبة ZATCA وبيانات الاتصال.') 
                  : t('Update supplier profile, tax settings and billing details.', 'تحديث ملف المورد وإعدادات الضريبة وبيانات السداد.')}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {/* Scrollable Form Body with Organized 2-Column Grid */}
        <div id="edit-party-form-container" className="flex-1 overflow-y-auto p-5 md:p-6 space-y-4">
          <form id="edit-party-form" onSubmit={handleSubmit} className="space-y-4">
            
            {/* Submit-level Error Alert */}
            {errors.submit && (
              <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-xs font-semibold border border-destructive/20 flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errors.submit}</span>
              </div>
            )}

            {/* Validation Summary Alert */}
            {Object.keys(errors).length > 0 && !errors.submit && (
              <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-xs font-semibold border border-destructive/20 flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{t('Please correct the highlighted fields below before saving.', 'يرجى تصحيح الحقول المحددة باللون الأحمر أدناه قبل الحفظ.')}</span>
              </div>
            )}

            {/* Section 1: Entity Information */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-primary" />
                  <span>{t('Entity Type & Profile', 'نوع الكيان والبيانات الأساسية')}</span>
                </span>
                
                {/* Segmented Party Type Control */}
                <div className="flex bg-muted p-0.5 rounded-lg border border-border">
                  <button 
                    type="button" 
                    onClick={() => setType('organization')} 
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                      type === 'organization' ? 'bg-background shadow-xs text-foreground font-bold' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Building2 size={13} />
                    <span>{t('Organization', 'منشأة')}</span>
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setType('individual')} 
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                      type === 'individual' ? 'bg-background shadow-xs text-foreground font-bold' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <User size={13} />
                    <span>{t('Individual', 'فرد')}</span>
                  </button>
                </div>
              </div>

              {type === 'organization' ? (
                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  {/* Business Name (English) */}
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                      <span>{t('Business Name (English)', 'اسم المنشأة (إنجليزي)')} <span className="text-destructive">*</span></span>
                    </label>
                    <input 
                      className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold transition-colors focus:outline-none focus:ring-1 ${
                        errors.nameEn ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                      }`} 
                      value={nameEn} 
                      onChange={e => { setNameEn(e.target.value); validateField('nameEn', e.target.value); }} 
                      placeholder="e.g. Al-Riyadh Technology Co."
                    />
                    {errors.nameEn && (
                      <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                        <AlertCircle size={12} />
                        <span>{errors.nameEn}</span>
                      </p>
                    )}
                  </div>

                  {/* Business Name (Arabic) */}
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                      <span>{t('Business Name (Arabic)', 'اسم المنشأة (عربي)')} <span className="text-destructive">*</span></span>
                    </label>
                    <input 
                      className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold arabic transition-colors focus:outline-none focus:ring-1 ${
                        errors.nameAr ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                      }`} 
                      value={nameAr} 
                      onChange={e => { setNameAr(e.target.value); validateField('nameAr', e.target.value); }} 
                      dir="rtl" 
                      placeholder="مثال: شركة تقنية الرياض المحدودة"
                    />
                    {errors.nameAr && (
                      <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                        <AlertCircle size={12} />
                        <span>{errors.nameAr}</span>
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid sm:grid-cols-3 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">
                      {t('First Name', 'الاسم الأول')} <span className="text-destructive">*</span>
                    </label>
                    <input 
                      className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold focus:outline-none focus:ring-1 ${
                        errors.firstName ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                      }`} 
                      value={firstName} 
                      onChange={e => { setFirstName(e.target.value); if (errors.firstName) setErrors(prev => ({ ...prev, firstName: '' })); }} 
                      placeholder="e.g. Abdullah"
                    />
                    {errors.firstName && <p className="text-[11px] font-medium text-destructive mt-0.5">{errors.firstName}</p>}
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">
                      {t('Last Name', 'اسم العائلة')} <span className="text-destructive">*</span>
                    </label>
                    <input 
                      className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold focus:outline-none focus:ring-1 ${
                        errors.lastName ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                      }`} 
                      value={lastName} 
                      onChange={e => { setLastName(e.target.value); if (errors.lastName) setErrors(prev => ({ ...prev, lastName: '' })); }} 
                      placeholder="e.g. Al-Otaibi"
                    />
                    {errors.lastName && <p className="text-[11px] font-medium text-destructive mt-0.5">{errors.lastName}</p>}
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">
                      {t('Arabic Name', 'الاسم بالعربي')} <span className="text-destructive">*</span>
                    </label>
                    <input 
                      className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold arabic focus:outline-none focus:ring-1 ${
                        errors.arabicName ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                      }`} 
                      value={arabicName} 
                      onChange={e => { setArabicName(e.target.value); if (errors.arabicName) setErrors(prev => ({ ...prev, arabicName: '' })); }} 
                      dir="rtl" 
                      placeholder="عبدالله العتيبي"
                    />
                    {errors.arabicName && <p className="text-[11px] font-medium text-destructive mt-0.5">{errors.arabicName}</p>}
                  </div>
                </div>
              )}
            </div>

            {/* Section 2: Tax & Legal Compliance (ZATCA VAT & CR) in 2 columns */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3">
              <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                <span>{t('Tax & Commercial Registration', 'الضريبة والسجل التجاري')}</span>
              </span>

              <div className="grid sm:grid-cols-2 gap-3.5 items-start">
                {/* VAT Registration Block */}
                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none py-1">
                    <input 
                      type="checkbox" 
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer" 
                      checked={vatRegistered} 
                      onChange={e => { 
                        setVatRegistered(e.target.checked); 
                        if (!e.target.checked) setErrors(prev => ({ ...prev, vatNumber: '' })); 
                      }} 
                    />
                    <span className="text-xs font-semibold text-foreground">{t('VAT Registered Entity', 'منشأة مسجلة ضريبياً')}</span>
                  </label>
                  
                  {vatRegistered ? (
                    <div className="space-y-1 fade-up">
                      <input 
                        className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-mono font-semibold focus:outline-none focus:ring-1 ${
                          errors.vatNumber ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                        }`} 
                        value={vatNumber} 
                        maxLength={15}
                        onChange={e => { 
                          setVatNumber(e.target.value); 
                          validateField('vatNumber', e.target.value); 
                        }} 
                        placeholder="310123456780003" 
                      />
                      {errors.vatNumber ? (
                        <p className="text-[11px] font-medium text-destructive flex items-center gap-1">
                          <AlertCircle size={12} />
                          <span>{errors.vatNumber}</span>
                        </p>
                      ) : /^3\d{13}3$/.test(vatNumber.trim()) ? (
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 size={12} />
                          <span>{t('Valid ZATCA 15-digit TIN format', 'صيغة الرقم الضريبي 15 رقم صحيحة')}</span>
                        </p>
                      ) : (
                        <p className="text-[10px] text-muted-foreground">{t('15 digits starting and ending with 3', '15 رقماً تبدأ وتنتهي بـ 3')}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground italic">{t('Check if entity is VAT-registered in KSA', 'حدد الخيار إذا كان الطرف مسجلاً في ضريبة القيمة المضافة')}</p>
                  )}
                </div>

                {/* Commercial Registration (CR) */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Commercial Registration (CR)', 'السجل التجاري')}</span>
                    <span className="text-[10px] text-muted-foreground font-normal">{t('10 digits', '10 أرقام')}</span>
                  </label>
                  <input 
                    className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-mono font-semibold focus:outline-none focus:ring-1 ${
                      errors.crNumber ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                    }`} 
                    value={crNumber} 
                    maxLength={10}
                    onChange={e => { setCrNumber(e.target.value); validateField('crNumber', e.target.value); }} 
                    placeholder="1010123456"
                  />
                  {errors.crNumber ? (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.crNumber}</span>
                    </p>
                  ) : /^\d{10}$/.test(crNumber.trim()) ? (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                      <CheckCircle2 size={12} />
                      <span>{t('Valid 10-digit Saudi CR format', 'رقم السجل التجاري صالح (10 أرقام)')}</span>
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Section 3: Contact & Primary Location in 2-column grid */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3">
              <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-primary" />
                <span>{t('Contact & Address', 'بيانات التواصل والعنوان')}</span>
              </span>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {/* Email */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">
                    {t('Email Address', 'البريد الإلكتروني')} <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground rtl:left-auto rtl:right-3 pointer-events-none" />
                    <input 
                      type="email" 
                      className={`h-9 w-full rounded-lg border bg-background pl-8.5 pr-3 rtl:pl-3 rtl:pr-8.5 text-xs font-semibold focus:outline-none focus:ring-1 ${
                        errors.email ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                      }`} 
                      value={email} 
                      onChange={e => { setEmail(e.target.value); validateField('email', e.target.value); }} 
                      placeholder="billing@company.com"
                    />
                  </div>
                  {errors.email && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.email}</span>
                    </p>
                  )}
                </div>

                {/* Phone */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">
                    {t('Phone Number', 'رقم الهاتف')} <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground rtl:left-auto rtl:right-3 pointer-events-none" />
                    <input 
                      type="tel" 
                      className={`h-9 w-full rounded-lg border bg-background pl-8.5 pr-3 rtl:pl-3 rtl:pr-8.5 text-xs font-mono font-semibold focus:outline-none focus:ring-1 ${
                        errors.phone ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                      }`} 
                      value={phone} 
                      onChange={e => { setPhone(e.target.value); validateField('phone', e.target.value); }} 
                      placeholder="0501234567"
                    />
                  </div>
                  {errors.phone && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.phone}</span>
                    </p>
                  )}
                </div>

                {/* City & District */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">{t('City', 'المدينة')}</label>
                  <input 
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20" 
                    value={city} 
                    onChange={e => setCity(e.target.value)} 
                    placeholder="Riyadh" 
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">{t('District', 'الحي')}</label>
                  <input 
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20" 
                    value={district} 
                    onChange={e => setDistrict(e.target.value)} 
                    placeholder="Al Olaya" 
                  />
                </div>
              </div>
            </div>

            {/* Section 4: Collapsible Additional Details (Terms & Address) */}
            <div className="pt-1">
              <button 
                type="button" 
                onClick={() => setShowMore(!showMore)} 
                className="inline-flex items-center gap-2 text-xs font-bold text-primary hover:underline cursor-pointer select-none py-1"
              >
                {showMore ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                <span>{showMore ? t('Hide additional details', 'إخفاء التفاصيل الإضافية') : t('+ Show additional business details (Address, Payment terms, Notes)', '+ عرض التفاصيل الإضافية (العنوان، شروط الدفع، الملاحظات)')}</span>
              </button>
            </div>

            {showMore && (
              <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3.5 fade-up">
                <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-primary" />
                  <span>{t('Additional Business Details', 'تفاصيل إضافية')}</span>
                </span>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Street', 'الشارع')}</label>
                    <input className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold" value={street} onChange={e => setStreet(e.target.value)} placeholder="King Fahd Rd" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Building Number', 'رقم المبنى')}</label>
                    <input className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold font-mono" value={buildingNumber} onChange={e => setBuildingNumber(e.target.value)} placeholder="1234" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Postal Code', 'الرمز البريدي')}</label>
                    <input className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold font-mono" value={postalCode} onChange={e => setPostalCode(e.target.value)} placeholder="12211" />
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Province / Region', 'المنطقة')}</label>
                    <input className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold" value={province} onChange={e => setProvince(e.target.value)} placeholder="Riyadh Province" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Additional Number', 'الرقم الإضافي')}</label>
                    <input className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold font-mono" value={additionalNumber} onChange={e => setAdditionalNumber(e.target.value)} placeholder="5678" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Country', 'الدولة')}</label>
                    <input className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold" value={country} onChange={e => setCountry(e.target.value)} placeholder="Saudi Arabia" />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Payment Terms', 'شروط الدفع')}</label>
                    <PartySelect value={paymentTerms} onChange={setPaymentTerms} label={t('Payment Terms','شروط الدفع')} options={['Due on receipt','Net 7','Net 15','Net 30','Net 60'].map(value=>({value,label:value}))}/>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Credit Limit (SAR)', 'الحد الائتماني')}</label>
                    <input type="number" min="0" step="0.01" className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-mono font-semibold" value={creditLimit} onChange={e => setCreditLimit(e.target.value)} placeholder="50000" />
                  </div>
                </div>

                {type === 'organization' && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-foreground">{t('Legal Name (English)', 'الاسم القانوني (إنجليزي)')}</label>
                      <input className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold" value={legalEn} onChange={e => setLegalEn(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-foreground">{t('Legal Name (Arabic)', 'الاسم القانوني (عربي)')}</label>
                      <input className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold arabic" value={legalAr} onChange={e => setLegalAr(e.target.value)} dir="rtl" />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">{t('Website', 'الموقع الإلكتروني')}</label>
                  <input className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold" value={website} onChange={e => setWebsite(e.target.value)} placeholder="https://company.sa" />
                </div>
                
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">{t('Notes & Special Instructions', 'ملاحظات وتعليمات خاصة')}</label>
                  <textarea className="w-full rounded-lg border border-border bg-background p-2.5 text-xs font-medium min-h-20 resize-none focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20" value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('Internal remarks or account notes...', 'ملاحظات داخلية حول الحساب...')} />
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Sticky Action Footer */}
        <div className="p-4 px-6 border-t border-border bg-card/60 flex items-center justify-between gap-3 mt-auto">
          <div className="text-xs text-muted-foreground hidden sm:block">
            <span className="text-destructive">*</span> {t('indicates required fields', 'تشير إلى حقول إلزامية')}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto rtl:sm:mr-auto rtl:sm:ml-0">
            <Button 
              type="button" 
              variant="outline" 
              size="sm"
              onClick={() => onOpenChange(false)} 
              className="h-9 px-4 rounded-lg text-xs font-semibold cursor-pointer flex-1 sm:flex-initial"
            >
              {t('Cancel', 'إلغاء')}
            </Button>
            <Button 
              type="submit" 
              form="edit-party-form" 
              size="sm"
              className="h-9 px-5 rounded-lg btn-primary shadow-xs text-xs font-semibold cursor-pointer flex-1 sm:flex-initial flex items-center justify-center gap-1.5" 
              disabled={isSaving}
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? t('Saving...', 'جاري الحفظ...') : t('Save Changes', 'حفظ التعديلات')}</span>
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
