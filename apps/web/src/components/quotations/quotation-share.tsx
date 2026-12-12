import { useState, useEffect } from 'react';
import { useGetCustomer, getGetCustomerQueryKey, type Quotation } from '@workspace/api-client-react';
import { Button, useTranslation } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Mail, Printer, Send, MessageCircle } from 'lucide-react';

export function QuotationShare({
  org,
  quotation,
  busy,
  onMarkSent,
}: {
  org: string;
  quotation: Quotation;
  busy: boolean;
  onMarkSent: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [phone, setPhone] = useState('');
  const [edited, setEdited] = useState(false);
  const customer = useGetCustomer(org, quotation.customerId, {
    query: { queryKey: getGetCustomerQueryKey(org, quotation.customerId), enabled: open && !!org, staleTime: 0 },
  });

  useEffect(() => {
    if (open && !edited) {
      setRecipient(customer.data?.primaryEmail || '');
      setPhone(customer.data?.primaryPhone || '');
    }
  }, [open, edited, customer.data?.primaryEmail, customer.data?.primaryPhone]);

  const subject = `Quotation ${quotation.quotationNumber}`;
  const message = [
    `Hello ${quotation.customerName || 'Customer'},`,
    '',
    `Please find quotation ${quotation.quotationNumber} below:`,
    ...(quotation.items || []).map(
      (item) => `• ${item.description} | Qty: ${item.quantity} | ${item.unitPrice} ${quotation.currency}`,
    ),
    '',
    `Total: ${quotation.totalAmount} ${quotation.currency}`,
    'Thank you for your business!',
  ].join('\n');

  const openGmail = () => {
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient.trim())}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openWhatsApp = () => {
    const digits = phone.replace(/[^\d]/g, '');
    const normalized = digits.startsWith('05') ? `966${digits.slice(1)}` : digits;
    const url = normalized
      ? `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <Button
        variant="primary"
        className="gap-2 cursor-pointer"
        onClick={() => {
          setEdited(false);
          setOpen(true);
        }}
      >
        <Send size={16} />
        {t('Share quotation', 'مشاركة عرض السعر')}
      </Button>

      <Dialog open={open} onOpenChange={(value) => { if (!busy) setOpen(value); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('Share Quotation', 'مشاركة عرض السعر')}</DialogTitle>
            <DialogDescription>
              {t('Share directly via WhatsApp or Gmail, or save as PDF.', 'شارك عبر واتساب أو البريد الإلكتروني، أو احفظه بصيغة PDF.')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5 text-xs font-semibold text-foreground">
                <span>{t('Customer Email', 'بريد العميل')}</span>
                <input
                  type="email"
                  maxLength={254}
                  className="field w-full h-9 text-xs"
                  value={recipient}
                  onChange={(e) => { setEdited(true); setRecipient(e.target.value); }}
                  placeholder="customer@example.com"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-semibold text-foreground">
                <span>{t('WhatsApp / Phone', 'رقم الواتساب')}</span>
                <input
                  type="text"
                  maxLength={30}
                  className="field w-full h-9 text-xs"
                  value={phone}
                  onChange={(e) => { setEdited(true); setPhone(e.target.value); }}
                  placeholder="+966 5X XXX XXXX"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                className="gap-2 bg-[#25D366] hover:bg-[#1ebe5d] text-white cursor-pointer"
                onClick={openWhatsApp}
              >
                <MessageCircle size={15} />
                {t('Send via WhatsApp', 'إرسال عبر واتساب')}
              </Button>

              <Button
                type="button"
                variant="primary"
                className="gap-2 cursor-pointer"
                disabled={busy}
                onClick={openGmail}
              >
                <Mail size={15} />
                {t('Send via Gmail', 'إرسال عبر Gmail')}
              </Button>

              <Button
                type="button"
                variant="secondary"
                className="gap-2 cursor-pointer"
                onClick={() => {
                  setOpen(false);
                  setTimeout(() => window.print(), 200);
                }}
              >
                <Printer size={15} />
                {t('Print / PDF', 'طباعة / PDF')}
              </Button>
            </div>
          </div>

          {quotation.status === 'DRAFT' && (
            <div className="border-t border-border pt-4 flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {t('Mark quotation as sent to customer?', 'تحديد عرض السعر كمرسل للعميل؟')}
              </p>
              <Button
                variant="secondary"
                disabled={busy}
                className="cursor-pointer"
                onClick={() => void onMarkSent()}
              >
                {busy ? t('Updating…', 'جارٍ التحديث…') : t('Mark as sent', 'تحديد كمرسل')}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
