import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  FileDown,
  Loader2,
  Percent,
  RefreshCw,
  Save,
  Sparkles,
  Tag,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { adminApi } from '../../api/services';
import QuotationPdfModal from '../../components/QuotationPdfModal';

const BASE_MONTHLY_RATE = 250000;

export default function AdminPromotionsPage() {
  const queryClient = useQueryClient();
  const { data: campaign, isLoading, isError, refetch } = useQuery({
    queryKey: ['adminPromotion'],
    queryFn: adminApi.getPromotion,
  });

  const [form, setForm] = useState({
    name: '',
    banner_text: '',
    is_active: true,
    starts_at: '',
    ends_at: '',
    discount_rates: { '1': 0, '6': 10, '12': 20 },
  });

  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);

  useEffect(() => {
    if (campaign) {
      const formatDateForInput = (isoStr) => {
        if (!isoStr) return '';
        const d = new Date(isoStr);
        return d.toISOString().slice(0, 16); // YYYY-MM-DDTHH:mm
      };

      setForm({
        name: campaign.name || '',
        banner_text: campaign.banner_text || '',
        is_active: campaign.is_active ?? true,
        starts_at: formatDateForInput(campaign.starts_at),
        ends_at: formatDateForInput(campaign.ends_at),
        discount_rates: {
          '1': campaign.discount_rates?.['1'] ?? 0,
          '6': campaign.discount_rates?.['6'] ?? 10,
          '12': campaign.discount_rates?.['12'] ?? 20,
        },
      });
    }
  }, [campaign]);

  const updateMutation = useMutation({
    mutationFn: adminApi.updatePromotion,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminPromotion'] });
      queryClient.invalidateQueries({ queryKey: ['current-promotion'] });
      queryClient.invalidateQueries({ queryKey: ['plans'] });
      setToast({ show: true, message: 'Đã lưu cấu hình chương trình ưu đãi thành công!', type: 'success' });
      setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 4000);
    },
    onError: (err) => {
      const errorMsg = err.response?.data?.detail || 'Không thể lưu cài đặt. Vui lòng thử lại.';
      setToast({ show: true, message: errorMsg, type: 'error' });
      setTimeout(() => setToast({ show: false, message: '', type: 'error' }), 4000);
    },
  });

  const handleRateChange = (months, value) => {
    const val = Math.max(0, Math.min(100, Number(value) || 0));
    setForm((prev) => ({
      ...prev,
      discount_rates: {
        ...prev.discount_rates,
        [months]: val,
      },
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    updateMutation.mutate({
      name: form.name,
      banner_text: form.banner_text,
      is_active: form.is_active,
      starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : undefined,
      ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : undefined,
      discount_rates: form.discount_rates,
    });
  };

  // Preview calculations
  const calculatePreview = (months) => {
    const fullPrice = months * BASE_MONTHLY_RATE;
    const rate = form.discount_rates[String(months)] || 0;
    const discounted = Math.round((fullPrice * (100 - rate)) / 100);
    const saving = fullPrice - discounted;
    return { fullPrice, discounted, saving, rate };
  };

  const preview1 = calculatePreview(1);
  const preview6 = calculatePreview(6);
  const preview12 = calculatePreview(12);

  // Status check
  const now = new Date();
  const startDate = form.starts_at ? new Date(form.starts_at) : null;
  const endDate = form.ends_at ? new Date(form.ends_at) : null;
  const isCurrentlyRunning =
    form.is_active &&
    startDate &&
    endDate &&
    startDate <= now &&
    now <= endDate;

  let statusLabel = 'Đang tắt';
  let statusTone = 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20';

  if (!form.is_active) {
    statusLabel = 'Đã tắt (Tạm dừng)';
    statusTone = 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20';
  } else if (startDate && now < startDate) {
    statusLabel = 'Sắp diễn ra';
    statusTone = 'bg-blue-500/10 text-blue-500 border-blue-500/20';
  } else if (endDate && now > endDate) {
    statusLabel = 'Đã hết hạn';
    statusTone = 'bg-amber-500/10 text-amber-500 border-amber-500/20';
  } else if (isCurrentlyRunning) {
    statusLabel = 'Đang diễn ra (Active)';
    statusTone = 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
  }

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
        <Loader2 className="animate-spin text-[var(--brand)]" size={24} />
        Đang tải thông tin ưu đãi…
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-16">
      {/* Toast Notification */}
      {toast.show && (
        <div
          role="status"
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 shadow-lg transition-all ${
            toast.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-950/90 text-emerald-200'
              : 'border-rose-500/30 bg-rose-950/90 text-rose-200'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span className="text-sm font-medium">{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Chương trình Ưu đãi
            </h1>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold ${statusTone}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {statusLabel}
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Thiết lập thời gian ưu đãi và tỷ lệ giảm giá cho các gói bản quyền Revit (1 tháng, 6 tháng, 1 năm).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQuoteModalOpen(true)}
            className="primary-button self-start text-xs font-bold !py-2 sm:self-auto shadow-sm"
            title="Xuất bảng báo giá PDF A4 chính thức"
          >
            <FileDown size={14} /> Xuất Báo Giá PDF
          </button>
          <button
            onClick={() => refetch()}
            className="secondary-button self-start text-xs font-semibold sm:self-auto"
            title="Tải lại dữ liệu"
          >
            <RefreshCw size={14} /> Làm mới
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-3">
        {/* Left column: Setup form */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <Sparkles size={18} className="text-amber-500" /> Cấu hình Chiến dịch
            </h2>

            <div className="mt-5 space-y-5">
              {/* Toggle Active */}
              <div className="flex items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] p-4">
                <div>
                  <strong className="block text-sm font-bold text-[var(--text-primary)]">
                    Kích hoạt chương trình ưu đãi
                  </strong>
                  <span className="text-xs text-[var(--text-secondary)]">
                    Bật để áp dụng giá ưu đãi và hiển thị banner thông báo trên website.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, is_active: !prev.is_active }))}
                  className="text-[var(--brand)] transition-colors"
                  aria-label={form.is_active ? 'Tắt ưu đãi' : 'Bật ưu đãi'}
                >
                  {form.is_active ? (
                    <ToggleRight size={38} className="text-emerald-500" />
                  ) : (
                    <ToggleLeft size={38} className="text-zinc-500" />
                  )}
                </button>
              </div>

              {/* Campaign Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Tên chiến dịch ưu đãi
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="VD: Chương trình ưu đãi ra mắt BIMAutomation"
                  className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--brand)] focus:outline-none"
                />
              </div>

              {/* Banner Text */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Nội dung Banner thông báo (Hiển thị trang Bảng giá)
                </label>
                <textarea
                  rows={2}
                  value={form.banner_text}
                  onChange={(e) => setForm((prev) => ({ ...prev, banner_text: e.target.value }))}
                  placeholder="VD: 🔥 Ưu đãi đặc biệt: Giảm 10% gói 6 tháng & 20% gói 1 năm!"
                  className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--brand)] focus:outline-none"
                />
              </div>

              {/* Duration: Start & End */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    <Calendar size={14} /> Thời gian bắt đầu
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={form.starts_at}
                    onChange={(e) => setForm((prev) => ({ ...prev, starts_at: e.target.value }))}
                    className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    <Clock size={14} /> Thời gian kết thúc
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={form.ends_at}
                    onChange={(e) => setForm((prev) => ({ ...prev, ends_at: e.target.value }))}
                    className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Discount Percentages Table */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <Percent size={18} className="text-emerald-500" /> Thiết lập Tỷ lệ Giảm giá
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Quy định mức giảm cho từng thời hạn bản quyền. Mức giá ưu đãi sẽ tự động được áp dụng khi tạo đơn hàng VietQR.
            </p>

            <div className="mt-6 space-y-4">
              {/* 1 Month */}
              <div className="flex flex-col gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <strong className="text-sm font-bold text-[var(--text-primary)]">Gói 1 tháng (Monthly)</strong>
                  <p className="text-xs text-[var(--text-secondary)]">Giá gốc: 250.000đ/tháng (khuyến nghị: 0% - không giảm)</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Giảm:</span>
                  <div className="relative w-24">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={form.discount_rates['1']}
                      onChange={(e) => handleRateChange('1', e.target.value)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] pr-7 pl-3 py-1.5 text-right font-mono text-sm font-bold text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
                    />
                    <span className="absolute top-2 right-2.5 text-xs text-[var(--text-muted)]">%</span>
                  </div>
                </div>
              </div>

              {/* 6 Months */}
              <div className="flex flex-col gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <strong className="text-sm font-bold text-[var(--text-primary)]">Gói 6 tháng (Semi-Annual)</strong>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      Đề xuất: 10%
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">Giá gốc: 1.500.000đ (250k × 6)</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Giảm:</span>
                  <div className="relative w-24">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={form.discount_rates['6']}
                      onChange={(e) => handleRateChange('6', e.target.value)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] pr-7 pl-3 py-1.5 text-right font-mono text-sm font-bold text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
                    />
                    <span className="absolute top-2 right-2.5 text-xs text-[var(--text-muted)]">%</span>
                  </div>
                </div>
              </div>

              {/* 12 Months */}
              <div className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <strong className="text-sm font-bold text-[var(--text-primary)]">Gói 1 năm (Annual - 12 tháng)</strong>
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                      Đề xuất: 20%
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">Giá gốc tính theo tháng lẻ: 3.000.000đ (250k × 12)</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Giảm:</span>
                  <div className="relative w-24">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={form.discount_rates['12']}
                      onChange={(e) => handleRateChange('12', e.target.value)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] pr-7 pl-3 py-1.5 text-right font-mono text-sm font-bold text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
                    />
                    <span className="absolute top-2 right-2.5 text-xs text-[var(--text-muted)]">%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="primary-button justify-center font-bold !py-3 px-8"
            >
              {updateMutation.isPending ? (
                <Loader2 className="animate-spin" size={18} />
              ) : (
                <Save size={18} />
              )}
              Lưu cấu hình ưu đãi
            </button>
          </div>
        </div>

        {/* Right column: Live Preview */}
        <div className="space-y-6">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <Tag size={18} className="text-[var(--brand)]" /> Xem trước Bảng giá
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Giá hiển thị cho khách hàng khi chương trình ưu đãi đang hiệu lực:
            </p>

            <div className="mt-5 space-y-3">
              {/* 1 Month Preview */}
              <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-primary)]">Gói 1 tháng</span>
                  <span className="font-mono text-xs font-semibold text-[var(--text-muted)]">
                    {preview1.rate > 0 ? `-${preview1.rate}%` : 'Không giảm'}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-xs text-[var(--text-secondary)]">Thanh toán:</span>
                  <strong className="font-mono text-base font-extrabold text-[var(--brand)]">
                    {preview1.discounted.toLocaleString('vi-VN')}đ
                  </strong>
                </div>
              </div>

              {/* 6 Months Preview */}
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-primary)]">Gói 6 tháng</span>
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
                    -{preview6.rate}%
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-xs text-[var(--text-muted)] line-through">
                    {preview6.fullPrice.toLocaleString('vi-VN')}đ
                  </span>
                  <strong className="font-mono text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                    {preview6.discounted.toLocaleString('vi-VN')}đ
                  </strong>
                </div>
                {preview6.saving > 0 && (
                  <p className="mt-1 text-right text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Tiết kiệm: {preview6.saving.toLocaleString('vi-VN')}đ ({Math.round(preview6.discounted / 6).toLocaleString('vi-VN')}đ/tháng)
                  </p>
                )}
              </div>

              {/* 12 Months Preview */}
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-primary)]">Gói 1 năm</span>
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-amber-600 dark:text-amber-400">
                    -{preview12.rate}%
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-xs text-[var(--text-muted)] line-through">
                    {preview12.fullPrice.toLocaleString('vi-VN')}đ
                  </span>
                  <strong className="font-mono text-base font-extrabold text-amber-600 dark:text-amber-400">
                    {preview12.discounted.toLocaleString('vi-VN')}đ
                  </strong>
                </div>
                {preview12.saving > 0 && (
                  <p className="mt-1 text-right text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    Tiết kiệm: {preview12.saving.toLocaleString('vi-VN')}đ ({Math.round(preview12.discounted / 12).toLocaleString('vi-VN')}đ/tháng)
                  </p>
                )}
              </div>
            </div>

            {/* Banner preview */}
            <div className="mt-6 border-t border-[var(--line)] pt-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Xem trước Banner thông báo
              </span>
              <div className="mt-2 rounded-lg border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/10 p-3 text-center">
                <span className="inline-block rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-600 dark:text-amber-400">
                  🔥 ƯU ĐÃI CÓ HẠN
                </span>
                <p className="mt-1 text-xs font-bold text-[var(--text-primary)]">
                  {form.banner_text || form.name || 'Nội dung thông báo'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </form>

      <QuotationPdfModal
        isOpen={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        isPromoActive={isCurrentlyRunning}
        campaignName={form.name}
      />
    </div>
  );
}
