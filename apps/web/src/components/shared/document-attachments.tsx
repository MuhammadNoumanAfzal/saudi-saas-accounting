import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { customFetch } from '@workspace/api-client-react';
import { useTranslation } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Paperclip, Upload, FileText, Image as ImageIcon, ExternalLink, Trash2, Loader2 } from 'lucide-react';

interface DocumentAttachmentsProps {
  orgId: string;
  entityType: 'BILL' | 'EXPENSE' | 'JOURNAL';
  entityId: string;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentAttachments({ orgId, entityType, entityId }: DocumentAttachmentsProps) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const { data: attachments = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['document-attachments', orgId, entityType, entityId],
    enabled: !!orgId && !!entityId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/attachments/${entityType}/${entityId}`),
  });

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      showAlert.error(
        t('Unsupported File', 'نوع ملف غير مدعوم'),
        t('Please upload a PDF, PNG, JPG, or WebP file.', 'يرجى رفع ملف PDF أو صورة PNG/JPG/WebP.')
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showAlert.error(
        t('File Too Large', 'الملف كبير جداً'),
        t('Maximum allowed size is 5 MB.', 'الحد الأقصى لحجم الملف هو 5 ميجابايت.')
      );
      return;
    }

    setUploading(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });

      await customFetch(`/api/organizations/${orgId}/attachments/${entityType}/${entityId}`, {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          dataBase64,
        }),
      });
      await refetch();
      showAlert.toast(t('Attachment uploaded!', 'تم رفع المرفق بنجاح!'), 'success');
    } catch (err) {
      showAlert.error(t('Upload Failed', 'فشل الرفع'), getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (att: any) => {
    const ok = await showAlert.confirm(
      t(`Remove ${att.fileName}?`, `حذف ${att.fileName}؟`),
      t('This supporting document will be permanently deleted.', 'سيتم حذف هذا المستند نهائياً.'),
      t('Delete', 'حذف'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    try {
      await customFetch(`/api/organizations/${orgId}/attachments/${att.id}`, { method: 'DELETE' });
      await refetch();
      showAlert.toast(t('Attachment removed', 'تم حذف المرفق'), 'success');
    } catch (err) {
      showAlert.error(t('Delete Failed', 'فشل الحذف'), getErrorMessage(err));
    }
  };

  if (!orgId || !entityId) return null;

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3.5 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-emerald-500/10 text-[#027C45] flex items-center justify-center">
            <Paperclip className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">
              {t('Supporting Documents / Receipts', 'المستندات والإيصالات المرفقة')}
            </h3>
            <p className="text-[11px] text-muted-foreground">
              {t('PDF, PNG, JPG, or WebP up to 5 MB', 'ملفات PDF أو صور حتى 5 ميجابايت')}
            </p>
          </div>
        </div>

        <div>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            onChange={handleFileSelected}
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="h-8.5 px-3 rounded-xl text-xs font-semibold text-[#027C45] border-[#027C45]/30 hover:bg-emerald-50 gap-1.5 cursor-pointer"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{uploading ? t('Uploading...', 'جاري الرفع...') : t('Attach PDF / Image', 'إرفاق ملف')}</span>
          </Button>
        </div>
      </div>

      {isLoading ? (
        <p className="text-xs text-muted-foreground">{t('Loading attachments...', 'جاري التحميل...')}</p>
      ) : attachments.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">
          {t('No supporting documents attached yet.', 'لا توجد مستندات مرفقة بعد.')}
        </p>
      ) : (
        <div className="divide-y divide-border/60 rounded-xl border border-border/70 bg-muted/15">
          {attachments.map((att: any) => {
            const isPdf = att.mimeType === 'application/pdf';
            const fileUrl = `/api/organizations/${orgId}/attachments/file/${att.id}`;
            return (
              <div key={att.id} className="flex items-center justify-between gap-3 p-2.5 px-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-lg bg-background border border-border flex items-center justify-center shrink-0 text-muted-foreground">
                    {isPdf ? <FileText className="w-4 h-4 text-rose-600" /> : <ImageIcon className="w-4 h-4 text-sky-600" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{att.fileName}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatSize(Number(att.fileSize || 0))} · {new Date(att.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t('View', 'عرض')}</span>
                  </a>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(att)}
                    className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
