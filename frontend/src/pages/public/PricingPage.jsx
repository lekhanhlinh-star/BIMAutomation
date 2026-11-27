import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { ArrowRight, ChevronDown, Copy, CreditCard, FileDown, FileText, Loader2, ShieldCheck, Sparkles, Tag } from 'lucide-react';
import { customerApi, publicApi } from '../../api/services';
import { useAuthStore } from '../../store/useAuthStore';
import { savePendingIntent } from '../../utils/pendingIntent';
import AccessibleDialog from '../../components/AccessibleDialog';
import AiToolIcon from '../../components/icons/AiToolIcon';
import QuotationPdfModal from '../../components/QuotationPdfModal';

const basePlans = [
  {
    id: 'p-trial', durationMonths: 0, name: 'Dùng thử 14 ngày', eyebrow: 'Bắt đầu không rủi ro', price: '0đ', period: '/ 14 ngày',
    description: 'Dùng trọn bộ BIMAutomation trên công việc thật trước khi quyết định.',
    features: ['Toàn bộ plugin và workflow AI', 'Không cần thẻ thanh toán', 'Dùng trên 1 máy cá nhân', 'Hỗ trợ cài đặt ban đầu'], cta: 'Bắt đầu dùng thử',
  },
  {
    id: 'p-month', durationMonths: 1, name: 'Gói cá nhân tháng', eyebrow: 'Linh hoạt theo dự án', price: '250.000đ', period: '/ tháng',
    description: 'Phù hợp khi bạn muốn bắt đầu gọn, thanh toán theo từng tháng.',
    features: ['Toàn bộ plugin BIMAutomation', 'Kết nối Codex, Claude và Cursor', 'Cập nhật tính năng trong thời hạn', 'Đổi máy làm việc linh hoạt'], cta: 'Chọn gói tháng',
  },
  {
    id: 'p-halfyear', durationMonths: 6, name: 'Gói cá nhân 6 tháng', eyebrow: 'Tối ưu theo tiến độ dự án', price: '1.500.000đ', period: '/ 6 tháng',
    equivalent: 'Thanh toán một lần cho 6 tháng', saving: '',
    description: 'Thời hạn hoàn hảo cho một giai đoạn dự án BIM lớn với chi phí tiết kiệm.',
    features: ['Toàn bộ plugin BIMAutomation', 'Kết nối Codex, Claude và Cursor', 'Ưu tiên giải đáp kỹ thuật', 'Đổi máy làm việc linh hoạt'], cta: 'Chọn gói 6 tháng',
  },
  {
    id: 'p-year', durationMonths: 12, name: 'Gói cá nhân năm', eyebrow: 'Tốt nhất cho người dùng thường xuyên', price: '2.500.000đ', period: '/ năm',
    equivalent: 'Tương đương 208.000đ/tháng', saving: 'Tiết kiệm 500.000đ',
    description: 'Một lần thanh toán cho cả năm, đủ thời gian để xây workflow làm việc ổn định.',
    features: ['Mọi quyền lợi của gói tháng', 'Tiết kiệm chi phí tối đa', 'Ưu tiên hỗ trợ qua Zalo', 'Nhận các bản cập nhật mới'], cta: 'Chọn gói năm', isPopular: true,
  },
];

const pricingFaqs = [
  { q: '14 ngày dùng thử có bị giới hạn tính năng không?', a: 'Không. Bạn có thể trải nghiệm trọn bộ plugin và workflow AI của BIMAutomation trên một máy trong 14 ngày, không cần nhập thông tin thẻ.' },
  { q: 'Gói tháng và gói năm khác nhau ở điểm nào?', a: 'Hai gói có cùng bộ tính năng. Gói tháng linh hoạt hơn; gói năm tiết kiệm 500.000đ và phù hợp nếu bạn dùng BIMAutomation thường xuyên.' },
  { q: 'Tôi có thể đổi sang máy tính khác không?', a: 'Có. Bạn có thể hủy liên kết thiết bị trong trang quản lý License rồi đăng nhập lại trên máy mới.' },
  { q: 'Sau khi thanh toán bao lâu thì được sử dụng?', a: 'License được kích hoạt tự động sau khi hệ thống xác nhận giao dịch VietQR, thường chỉ mất vài giây.' },
  { q: 'Tôi mua cá nhân nhưng cần hóa đơn VAT thì sao?', a: 'BIMAutomation hỗ trợ xuất hóa đơn điện tử hợp lệ. Bạn chỉ cần cung cấp thông tin xuất hóa đơn khi thanh toán.' },
];

export default function PricingPage() {
  const { data: apiPlans = [], isLoading } = useQuery({ queryKey: ['plans'], queryFn: publicApi.getPlans });
  const { data: promoData } = useQuery({ queryKey: ['current-promotion'], queryFn: publicApi.getPromotionCampaign });
  const isPromoActive = Boolean(promoData?.is_active && promoData?.campaign);
  const promoCampaign = promoData?.campaign;
  const promoPlans = promoData?.plans || [];

  const authenticated = useAuthStore((state) => state.isAuthenticated);
  const navigate = useNavigate();
  const outletContext = useOutletContext();
  const onOpenConsultation = outletContext?.onOpenConsultation || (() => {});
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState(null);
  const [authPrompt, setAuthPrompt] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [order, setOrder] = useState(null);
  const [qr, setQr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openFaq, setOpenFaq] = useState(0);
  const [copiedField, setCopiedField] = useState('');
  const [quotationModalOpen, setQuotationModalOpen] = useState(false);

  const plans = useMemo(() => basePlans.map((plan) => {
    if (plan.durationMonths === 0) return plan;
    const apiPlan = apiPlans.find((candidate) => candidate.durationMonths === plan.durationMonths)
      || apiPlans.find((candidate) => candidate.period === plan.period);

    const promo = isPromoActive ? promoPlans.find((p) => p.duration_months === plan.durationMonths) : null;

    if (promo && promo.discount_percent > 0) {
      const perMonth = Math.round(promo.discounted_price / plan.durationMonths);
      return {
        ...plan,
        checkoutId: apiPlan?.id || plan.id,
        isPromo: true,
        discountPercent: promo.discount_percent,
        regularPrice: `${promo.regular_price.toLocaleString('vi-VN')}đ`,
        price: `${promo.discounted_price.toLocaleString('vi-VN')}đ`,
        rawPriceNumber: promo.discounted_price,
        rawRegularNumber: promo.regular_price,
        equivalent: `Tương đương ${perMonth.toLocaleString('vi-VN')}đ/tháng`,
        saving: `Tiết kiệm ${promo.saving_amount.toLocaleString('vi-VN')}đ`,
      };
    }

    return {
      ...plan,
      checkoutId: apiPlan?.id || plan.id,
      isPromo: false,
    };
  }), [apiPlans, isPromoActive, promoPlans]);

  const choose = useCallback((plan) => {
    setSelected(plan);
    setError('');
    if (plan.durationMonths === 0) {
      if (!authenticated) {
        savePendingIntent({ type: 'download', returnTo: '/download' });
        navigate('/login');
      } else navigate('/download');
      return;
    }
    if (!authenticated) setAuthPrompt(true);
    else setCheckout(true);
  }, [authenticated, navigate]);

  useEffect(() => {
    const planId = params.get('plan');
    if (authenticated && params.get('checkout') === '1' && planId) {
      const plan = plans.find((item) => String(item.checkoutId || item.id) === planId);
      if (plan) {
        choose(plan);
        setParams({}, { replace: true });
      }
    }
  }, [authenticated, params, plans, choose, setParams]);

  useEffect(() => {
    if (!order?.id || order.status === 'PAID') return undefined;
    const intervalId = setInterval(async () => {
      try { setOrder(await customerApi.getOrder(order.id)); } catch {}
    }, 3000);
    return () => clearInterval(intervalId);
  }, [order?.id, order?.status]);

  const auth = (path) => {
    savePendingIntent({ type: 'checkout', planId: selected.checkoutId || selected.id, returnTo: '/pricing' });
    navigate(path);
  };

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const created = (await customerApi.createOrder(selected.checkoutId || selected.id)).data;
      setOrder(created);
      setQr(await customerApi.getOrderQr(created.id));
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Không thể tạo đơn hàng. Vui lòng thử lại.');
    } finally { setBusy(false); }
  };

  const close = () => {
    setAuthPrompt(false); setCheckout(false); setOrder(null); setQr(null); setError(''); setCopiedField('');
  };

  const copyText = (value, field) => {
    navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 2000);
  };

  return (
    <div className="pricing-page pb-24 sm:pb-32">
      <section className="pricing-hero relative overflow-hidden border-b border-[var(--line)]">
        <div className="page-shell relative py-16 text-center sm:py-24">
          <h1 className="mx-auto max-w-4xl text-[clamp(2.5rem,5.2vw,4.5rem)] font-extrabold leading-[1.06] tracking-[-0.045em] text-balance">
            Một bộ công cụ. Chọn thời gian phù hợp.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-[var(--text-secondary)] sm:text-lg sm:leading-8">
            Không chia nhỏ tính năng, không bắt bạn chọn module. Mỗi gói cá nhân đều mở toàn bộ plugin BIMAutomation và workflow cùng AI.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-[var(--text-secondary)]">
              <span className="pricing-assurance">Không cần thẻ khi dùng thử</span>
              <span className="pricing-assurance">Gia hạn khi bạn cần</span>
              <span className="pricing-assurance">Revit 2022–2027</span>
            </div>
            <button
              type="button"
              onClick={() => setQuotationModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-3.5 py-1.5 text-xs font-bold text-[var(--brand)] hover:bg-[var(--brand)]/15 transition-colors cursor-pointer"
            >
              <FileDown size={14} aria-hidden="true" /> Xuất Báo Giá PDF
            </button>
          </div>

          {isPromoActive && promoCampaign && (
            <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-amber-500/35 bg-[var(--surface-raised)] p-5 text-center shadow-sm">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                  Chương trình ưu đãi có hạn
                </span>
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Áp dụng đến hết {new Date(promoCampaign.ends_at).toLocaleDateString('vi-VN')}
                </span>
              </div>
              <p className="mt-2.5 text-base font-bold text-[var(--text-primary)]">
                {promoCampaign.banner_text || promoCampaign.name}
              </p>
              <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-4 py-2 text-xs font-bold text-[var(--text-secondary)]">
                <span>1 tháng: <strong>Giá gốc</strong></span>
                <span className="text-amber-500">•</span>
                <span>6 tháng: <strong className="text-emerald-500">Giảm 10%</strong></span>
                <span className="text-amber-500">•</span>
                <span>1 năm: <strong className="text-emerald-500">Giảm 20%</strong></span>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="page-shell">
        {isLoading ? (
          <div className="flex items-center justify-center gap-3 py-24 text-sm text-[var(--text-secondary)]"><Loader2 className="animate-spin text-[var(--brand)]" size={22} /> Đang chuẩn bị bảng giá…</div>
        ) : (
          <section className="pricing-personal-grid" aria-label="Các gói BIMAutomation dành cho cá nhân">
            {plans.map((plan) => (
              <article key={plan.id} className={`pricing-personal-card rounded-xl border border-[var(--line)] shadow-sm ${plan.isPopular ? 'is-popular' : ''}`}>
                {plan.isPopular && <div className="pricing-popular-label">Đáng chọn nhất</div>}
                <div>
                  <span className="text-xs font-semibold text-[var(--brand)]">{plan.eyebrow}</span>
                  <h2 className="mt-3 text-xl font-extrabold leading-tight tracking-[-0.03em]">{plan.name}</h2>
                  <p className="mt-3 min-h-14 text-sm leading-6 text-[var(--text-secondary)]">{plan.description}</p>
                </div>
                <div className="mt-7 border-y border-[var(--line)] py-6">
                  {plan.isPromo && (
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="text-xs font-medium text-[var(--text-muted)] line-through">{plan.regularPrice}</span>
                      <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/15 px-2 py-0.5 text-[11px] font-extrabold text-rose-500">
                        <Tag size={12} /> -{plan.discountPercent}%
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-end gap-2">
                    <strong className="font-mono text-3xl font-extrabold tracking-[-0.06em] sm:text-4xl text-[var(--brand)]">{plan.price}</strong>
                    <span className="pb-1 text-xs text-[var(--text-muted)]">{plan.period}</span>
                  </div>
                  {plan.equivalent && <p className="mt-2 text-xs font-semibold text-[var(--text-secondary)]">{plan.equivalent}</p>}
                  {plan.saving && <span className="mt-3 inline-flex bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">{plan.saving}</span>}
                </div>
                <ul className="mt-7 flex-1 space-y-3.5">
                  {plan.features.map((feature) => (
                    <li key={feature} className="pricing-feature-item">
                      {feature.includes('Codex') && (
                        <span className="mr-2 inline-flex shrink-0 items-center gap-1.5 align-middle text-[var(--text-primary)]" aria-hidden="true">
                          <AiToolIcon tool="codex" size={18} />
                          <AiToolIcon tool="claude" size={18} />
                          <AiToolIcon tool="cursor" size={18} />
                        </span>
                      )}
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <button onClick={() => choose(plan)} className={plan.isPopular ? 'primary-button mt-8 w-full justify-center' : 'secondary-button mt-8 w-full justify-center'}>{plan.cta} <ArrowRight size={18} strokeWidth={1.8} /></button>
              </article>
            ))}
          </section>
        )}

        <section className="pricing-solo-proof">
          <div>
            <span className="home-kicker">Được thiết kế cho một người làm việc hiệu quả hơn</span>
            <h2 className="mt-5 max-w-2xl text-3xl font-extrabold leading-tight tracking-[-0.045em] sm:text-5xl text-balance">Không cần mua từng plugin. Không cần tự ghép từng công cụ.</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[[ 'Một tài khoản cá nhân', 'Đăng nhập và quản lý license của bạn ở một nơi.'], ['Một bộ cài', 'Dùng cùng các phiên bản Revit 2022 đến 2027 trên máy.'], ['Có người hỗ trợ', 'Nhận trợ giúp khi cài đặt hoặc chuyển sang workflow mới.']].map(([title, description]) => (
              <article key={title}><h3>{title}</h3><p>{description}</p></article>
            ))}
          </div>
        </section>

        <section className="pricing-faq-grid">
          <div>
            <span className="home-kicker">Cần biết trước khi bắt đầu</span>
            <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">Câu hỏi về gói cá nhân</h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-[var(--text-secondary)]">Nếu công việc của bạn có yêu cầu riêng, hãy gửi một file mẫu để đội ngũ BIMAutomation tư vấn đúng workflow.</p>
            <button onClick={onOpenConsultation} className="home-arrow-link mt-6">Trao đổi với chúng tôi <ArrowRight size={18} strokeWidth={1.8} /></button>
          </div>
          <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {pricingFaqs.map((faq, index) => {
              const isOpen = openFaq === index;
              return <article key={faq.q}>
                <button onClick={() => setOpenFaq(isOpen ? -1 : index)} className="flex min-h-[72px] w-full items-center justify-between gap-5 py-5 text-left text-sm font-bold"><span>{faq.q}</span><ChevronDown size={18} strokeWidth={1.8} className={`shrink-0 transition-transform ${isOpen ? 'rotate-180 text-[var(--brand)]' : 'text-[var(--text-muted)]'}`} /></button>
                {isOpen && <p className="pb-6 pr-8 text-sm leading-7 text-[var(--text-secondary)]">{faq.a}</p>}
              </article>;
            })}
          </div>
        </section>

        <section className="pricing-team-note">
          <div>
            <strong>Mua cho đội BIM hoặc doanh nghiệp?</strong>
            <span>Chúng tôi có chính sách nhiều máy, xuất hóa đơn VAT và cung cấp bảng báo giá chính thức.</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setQuotationModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--brand)] transition-colors cursor-pointer"
            >
              <FileText size={15} className="text-[var(--brand)]" /> Xuất báo giá PDF
            </button>
            <button onClick={onOpenConsultation}>Nhận báo giá đội nhóm <ArrowRight size={18} strokeWidth={1.8} /></button>
          </div>
        </section>
      </div>

      <AccessibleDialog open={authPrompt} onClose={close} title={`Tiếp tục với ${selected?.name || 'gói đã chọn'}`} description="Đăng nhập hoặc tạo tài khoản để thanh toán. Gói đã chọn sẽ được giữ lại.">
        <div className="grid gap-3 pt-2"><button onClick={() => auth('/login')} className="primary-button justify-center font-bold !py-3">Đăng nhập bằng Google</button><button onClick={() => auth('/register')} className="secondary-button justify-center font-semibold !py-3">Tạo tài khoản mới</button></div>
      </AccessibleDialog>

      <AccessibleDialog open={checkout} onClose={close} title={order?.status === 'PAID' ? 'Thanh toán thành công' : 'Thanh toán đơn hàng'} description={!order ? `${selected?.name} · ${selected?.price}` : undefined}>
        {order?.status === 'PAID' ? (
          <div className="py-4 text-center"><ShieldCheck size={48} strokeWidth={1.8} className="mx-auto text-emerald-500" /><h3 className="mt-4 text-lg font-bold">Giao dịch thành công!</h3><p className="mt-2 text-sm text-[var(--text-secondary)]">License đã được kích hoạt trong tài khoản của bạn.</p><button onClick={() => navigate('/account/licenses')} className="primary-button mt-6 w-full justify-center">Xem License của tôi</button></div>
        ) : !order ? (
          <div className="pt-2">
            <div className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] p-4 text-sm">
              {selected?.isPromo && (
                <>
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span>Giá niêm yết</span>
                    <span className="font-mono line-through">{selected?.regularPrice}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <span>Ưu đãi áp dụng (-{selected?.discountPercent}%)</span>
                    <span className="font-mono">-{selected?.saving?.replace('Tiết kiệm ', '')}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between border-t border-[var(--line)] pt-2">
                <span className="font-semibold text-[var(--text-secondary)]">Tổng thanh toán</span>
                <strong className="font-mono text-lg text-[var(--brand)]">{selected?.price}</strong>
              </div>
            </div>
            {error && <p role="alert" className="mt-3 text-sm font-medium text-rose-500">{error}</p>}
            <button onClick={create} disabled={busy} className="primary-button mt-5 w-full justify-center">
              {busy ? <Loader2 className="animate-spin" size={18} strokeWidth={1.8} /> : <CreditCard size={18} strokeWidth={1.8} />} Tạo mã thanh toán VietQR
            </button>
          </div>
        ) : (
          <div className="pt-2 text-center">
            <div className="mb-3 inline-flex items-center gap-2 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-600">
              <Loader2 size={13} className="animate-spin" /> Đang chờ thanh toán VietQR
            </div>
            {qr && (
              <>
                <div className="mx-auto mt-2 h-56 w-56 border border-[var(--line)] bg-white p-3">
                  <img className="h-full w-full object-contain" src={qr.qr_code_url} alt={`Mã QR thanh toán đơn ${qr.order_code}`} />
                </div>
                <div className="mt-4 space-y-2 border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5 text-left text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">Số tiền thanh toán:</span>
                    <strong className="font-mono text-base text-[var(--brand)]">{Number(qr.amount).toLocaleString('vi-VN')}đ</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">Nội dung CK:</span>
                    <div className="flex items-center gap-1">
                      <strong className="font-mono">{qr.payment_content}</strong>
                      <button onClick={() => copyText(qr.payment_content, 'memo')} title="Sao chép nội dung"><Copy size={14} /></button>
                    </div>
                  </div>
                  {copiedField === 'memo' && <p className="text-right text-[11px] font-semibold text-emerald-500">Đã sao chép!</p>}
                </div>
              </>
            )}
            <p className="mt-5 text-xs text-[var(--text-muted)]">License được kích hoạt tự động ngay khi giao dịch hoàn tất.</p>
          </div>
        )}
      </AccessibleDialog>

      <QuotationPdfModal
        isOpen={quotationModalOpen}
        onClose={() => setQuotationModalOpen(false)}
        isPromoActive={isPromoActive}
        campaignName={promoCampaign?.name}
      />
    </div>
  );
}
