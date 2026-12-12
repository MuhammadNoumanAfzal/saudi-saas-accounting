import { useState, useRef, useEffect } from 'react';
import { Link } from 'wouter';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, cn } from '@/lib/utils';
import { Sparkles, X, Send, ArrowUpRight, Bot } from 'lucide-react';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actionLink?: { label: string; href: string } | null;
}

const QUICK_PROMPTS = [
  'Show my Profit & Loss',
  'What is my ZATCA VAT?',
  'Check Inventory & Low Stock',
  'Payroll & GOSI Summary',
];

export function AiChatbot() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Assalam-o-Alaikum! I am your **KB Daftar AI Assistant**. Ask me anything about your live Sales, VAT, Profit, Inventory, Payroll, or Fixed Assets.',
    },
  ]);

  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  if (!orgId) return null;

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setMessages((prev) => [...prev, { id: String(Date.now()), role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);
    try {
      const res: any = await customFetch(`/api/organizations/${orgId}/ai-assistant/chat`, {
        method: 'POST',
        body: JSON.stringify({ message: trimmed }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          role: 'assistant',
          text: res?.reply || 'Done.',
          actionLink: res?.actionLink || null,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: String(Date.now() + 1), role: 'assistant', text: 'Could not reach assistant. Please try again.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const renderText = (text: string) => {
    return text.split('\n').map((line, i) => (
      <p key={i} className={i > 0 ? 'mt-1' : ''}>
        {line.split(/(\*\*.*?\*\*)/g).map((part, j) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={j} className="font-bold">
              {part.slice(2, -2)}
            </strong>
          ) : (
            part
          )
        )}
      </p>
    ));
  };

  return (
    <div className={cn('fixed bottom-5 z-40 print:hidden', isRtl ? 'left-5' : 'right-5')}>
      {open ? (
        <div className="w-[340px] sm:w-[380px] h-[500px] max-h-[80vh] rounded-2xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-[#027C45] text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-white/15 flex items-center justify-center">
                <Bot className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-sm font-bold leading-tight">{t('KB Daftar AI', 'مساعد KB Daftar الذكي')}</p>
                <p className="text-[11px] text-emerald-100">{t('Live Financial Assistant', 'مساعد مالي مباشر')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
              aria-label="Close AI Assistant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-muted/20">
            {messages.map((m) => (
              <div key={m.id} className={cn('flex flex-col', m.role === 'user' ? 'items-end' : 'items-start')}>
                <div
                  className={cn(
                    'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs',
                    m.role === 'user'
                      ? 'bg-[#027C45] text-white rounded-br-sm'
                      : 'bg-card border border-border text-foreground rounded-bl-sm'
                  )}
                >
                  {renderText(m.text)}
                  {m.actionLink && (
                    <Link
                      href={m.actionLink.href}
                      onClick={() => setOpen(false)}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#027C45] hover:underline"
                    >
                      {m.actionLink.label}
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="text-xs text-muted-foreground px-2">{t('Analyzing live data...', 'جاري التحليل...')}</div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Prompts */}
          <div className="px-3 py-2 border-t border-border/60 bg-card flex gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendMessage(p)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-muted hover:bg-emerald-50 hover:text-[#027C45] text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-2.5 border-t border-border bg-card flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('Ask about sales, VAT, stock, payroll...', 'اسأل عن المبيعات، الضريبة، المخزون...')}
              className="flex-1 h-9 px-3 rounded-xl border border-border bg-background text-xs focus:outline-none focus:border-[#027C45]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="h-9 w-9 rounded-xl bg-[#027C45] hover:bg-[#026437] disabled:opacity-50 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-12 px-4 rounded-full bg-[#027C45] hover:bg-[#026437] text-white shadow-lg hover:shadow-xl transition-all flex items-center gap-2 font-bold text-xs cursor-pointer"
          title={t('Open KB Daftar AI Assistant', 'افتح المساعد الذكي')}
        >
          <Sparkles className="w-4 h-4" />
          <span className="hidden sm:inline">{t('Ask AI', 'اسأل الذكاء')}</span>
        </button>
      )}
    </div>
  );
}
