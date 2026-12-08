import { useEffect } from 'react';
import { BookOpen, Scale, ShieldCheck, X } from 'lucide-react';

interface ModelInfoModalProps {
  open: boolean;
  onClose: () => void;
}

export function ModelInfoModal({ open, onClose }: ModelInfoModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/40 p-4 backdrop-blur-[1px] dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E5E2DC] bg-[#FAF9F6] shadow-2xl dark:border-[#2E2D29] dark:bg-[#111110]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E2DC] bg-[#FFFFFF] px-6 py-4 dark:border-[#2E2D29] dark:bg-[#191917]">
          <div className="flex items-center gap-2.5">
            <BookOpen
              className="h-5 w-5 text-[#0F766E] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <h2
              id="about-modal-title"
              className="text-base font-semibold text-[#141413] dark:text-[#F3F1EC]"
            >
              Hakkında &amp; Sorumluluk Reddi
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Hakkında Penceresini Kapat"
            className="rounded-lg border border-transparent p-1.5 text-[#57534E] transition-colors hover:border-[#E5E2DC] hover:bg-[#FAF9F6] hover:text-[#141413] dark:text-[#A8A29E] dark:hover:border-[#3E3D37] dark:hover:bg-[#22221F] dark:hover:text-[#F3F1EC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        <div className="space-y-4 p-6">
          <div className="rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] p-4 text-sm leading-relaxed text-[#141413] dark:border-[#2E2D29] dark:bg-[#191917] dark:text-[#F3F1EC]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#2DD4BF]"
                aria-hidden="true"
              />
              <div className="space-y-2">
                <p className="font-semibold">Bu araç ne yapar?</p>
                <p className="text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                  KVKK Kontrol; metinleri, destek taleplerini, sözleşmeleri veya raporları
                  paylaşmadan önce içlerinde kişisel veri ya da özel nitelikli kişisel veri bulunup
                  bulunmadığını cümlelere göre işaretler ve isterseniz hassas alanları tek tıkla
                  maskeler.
                </p>
                <p className="text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                  Tarama geçmişiniz ve hassasiyet ayarlarınız yalnızca kendi tarayıcınızda saklanır.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2]/70 p-4 dark:border-[#991B1B] dark:bg-[#450A0A]/55">
            <div className="flex items-start gap-2.5">
              <Scale
                className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C] dark:text-[#FCA5A5]"
                aria-hidden="true"
              />
              <div className="space-y-1.5 text-xs leading-relaxed text-[#7F1D1D] dark:text-[#FECACA]">
                <h3 className="font-semibold">Hukuki Sorumluluk Reddi</h3>
                <p>
                  Bu uygulama 6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında{' '}
                  <strong>ön kontrol</strong> amacıyla hazırlanmıştır. Gösterilen risk derecesi
                  ve kategori etiketleri <strong>hukuki danışmanlık yerine geçmez</strong>.
                </p>
                <p>
                  Kesin uyum değerlendirmesi ve veri paylaşım kararları öncesinde yetkili hukuk ve
                  bilgi güvenliği ekiplerinin incelemesi esastır.
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#115E59]"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
