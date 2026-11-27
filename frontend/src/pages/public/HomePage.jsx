import React, { useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowRight, CheckCircle2, ChevronDown, Download,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { savePendingIntent } from '../../utils/pendingIntent';
import { publicApi } from '../../api/services';
import AiToolIcon from '../../components/icons/AiToolIcon';

const outcomes = [
  {
    number: '01',
    title: 'Vẽ thép hàng loạt, vẫn đúng cách bạn làm',
    description: 'Gọi cấu hình đã lưu theo tên hệ cột, dầm, vách hoặc móng. BIMAutomation áp dụng đồng nhất cho toàn bộ cấu kiện cần xử lý.',
  },
  {
    number: '02',
    title: 'Đưa bảng Excel vào thẳng quy trình Revit',
    description: 'Dùng bảng thép dầm quen thuộc của đội ngũ để tạo mô hình. Không cần nhập lại từng thông số hay chuyển dữ liệu qua nhiều bước.',
  },
  {
    number: '03',
    title: 'Đi tiếp từ mô hình đến hồ sơ',
    description: 'Sau khi dựng thép, tiếp tục tạo mặt cắt, bố trí sheet, ghi kích thước và gắn tag trong cùng một luồng công việc.',
  },
];

const pluginGroups = [
  {
    title: 'Bố trí thép sàn', label: 'Ảnh chụp trong Revit 2025', image: '/assets/product/real/slab-rebar-revit-2025.jpg',
    alt: 'Cửa sổ Bố trí thép sàn của BIMAutomation đang xem trước hai lớp thép trên mô hình Revit 2025',
    description: 'Chọn ô sàn, cấu hình lớp dưới và lớp trên, sau đó xem trước toàn bộ thanh thép ngay trong mô hình đang mở.',
    items: ['Xem trước 2D / 3D', 'Cấu hình từng phương', 'Kiểm tra trước khi tạo'], className: 'lg:col-span-7',
  },
  {
    title: 'Bố trí thép vách', label: 'Ảnh chụp trong Revit 2025', image: '/assets/product/real/wall-rebar-revit-2025.jpg',
    alt: 'Cửa sổ Wall Rebar của BIMAutomation với mặt cắt ngang, mặt cắt dọc và xem trước 3D trong Revit 2025',
    description: 'Thiết lập thép dọc, thép ngang, thép giằng và lớp bảo vệ với mặt cắt cùng bản xem trước 3D trên một màn hình.',
    items: ['Mặt cắt ngang', 'Mặt cắt dọc', 'Review 3D'], className: 'lg:col-span-5',
  },
  {
    title: 'Bố trí thép dầm', label: 'Ảnh chụp trong Revit 2025', image: '/assets/product/real/beam-rebar-revit-2025.jpg',
    alt: 'Cửa sổ Quick Setting để bố trí thép dầm và xem trước mô hình 3D trong Revit 2025',
    description: 'Nhập thép chủ, thép tăng cường, đai và tùy chọn triển khai sheet trong cửa sổ làm việc trực tiếp của plugin.',
    items: ['Thép chủ và tăng cường', 'Cấu hình đai', 'Xem trước 3D'], className: 'lg:col-span-5',
  },
  {
    title: 'MCP Server trong Revit', label: 'Ảnh chụp trong Revit 2025', image: '/assets/product/real/mcp-server-revit-2025.jpg',
    alt: 'Cửa sổ RevitAPP MCP Server đang chạy và hiển thị danh sách công cụ AI trong Revit 2025',
    description: 'MCP Server chạy cùng Revit, cho phép chọn AI client, sao chép cấu hình kết nối và kiểm tra các công cụ đang sẵn sàng.',
    items: ['Claude Desktop', 'Cấu hình kết nối', 'Danh sách tool đang chạy'], className: 'lg:col-span-7',
  },
];

const faqs = [
  { q: 'Tôi có cần biết viết prompt phức tạp không?', a: 'Không. Bạn có thể dùng câu lệnh tiếng Việt tự nhiên hoặc gọi đúng tên cấu hình đã lưu, ví dụ “vẽ hệ cột C7 theo cấu hình đã lưu”.' },
  { q: 'AI có tự ý thay đổi mô hình Revit không?', a: 'Không. Bạn luôn được xem lại yêu cầu và xác nhận trước khi những thay đổi quan trọng được ghi vào mô hình.' },
  { q: 'Tôi có bắt buộc dùng AI mới sử dụng được plugin không?', a: 'Không. Các công cụ chính vẫn có giao diện nút bấm trực tiếp trên Ribbon. AI là cách làm nhanh hơn khi bạn muốn ghép nhiều thao tác thành một yêu cầu.' },
  { q: 'Có thể dùng Codex, Claude hoặc Cursor không?', a: 'BIMAutomation được thiết kế để kết nối với các AI client tương thích MCP. Khả năng sử dụng cụ thể phụ thuộc vào cấu hình và tính năng MCP của từng client.' },
  { q: 'BIMAutomation hỗ trợ phiên bản nào?', a: 'Một bộ cài dùng cho Autodesk Revit 2022–2027 trên Windows 10/11 64-bit và tự nhận diện các phiên bản Revit đang có trên máy.' },
];

export default function HomePage() {
  const navigate = useNavigate();
  const outletContext = useOutletContext();
  const onOpenConsultation = outletContext?.onOpenConsultation || (() => {});
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [openFaq, setOpenFaq] = useState(0);
  const [quickForm, setQuickForm] = useState({ name: '', phone: '', email: '' });
  const [formSent, setFormSent] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const startTrial = () => {
    if (isAuthenticated) return navigate('/download');
    savePendingIntent({ type: 'download', returnTo: '/download' });
    navigate('/login');
  };

  const handleQuickSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    setFormLoading(true);
    try {
      await publicApi.sendFeedback({
        name: quickForm.name.trim(),
        email: quickForm.email.trim(),
        category: 'Tư vấn BIMAutomation',
        content: `[LEAD TRANG CHỦ] SĐT: ${quickForm.phone.trim()}`,
      });
      setFormSent(true);
    } catch {
      setFormError('Không thể gửi yêu cầu lúc này. Vui lòng thử lại hoặc đặt lịch trực tiếp qua nút Đặt lịch demo.');
    } finally {
      setFormLoading(false);
    }
  };

  return (
    <div className="home-page pb-20 sm:pb-28">
      <section className="home-hero relative overflow-hidden border-b border-[var(--line)]">
        <div className="editorial-shell editorial-hero-grid">
          <div className="editorial-hero-copy">
            <h1 className="editorial-title">
              Ít thao tác. Nhiều việc hoàn thành.
            </h1>
            <p className="editorial-subtitle">Plugin Revit cho kỹ sư kết cấu</p>
            <p className="editorial-description">
              Tự động hóa bố trí cốt thép, vẽ thép, kiểm tra và xuất bản vẽ phù hợp tiêu chuẩn Việt Nam. Tích hợp AI để tăng tốc tiến độ và giảm sai sót.
            </p>
            <div className="editorial-actions">
              <button type="button" onClick={startTrial} className="editorial-primary">Dùng thử 14 ngày</button>
              <a href="#workflow" className="editorial-secondary">
                Xem workflow thực tế
              </a>
            </div>
          </div>

          <figure className="editorial-hero-media">
            <div className="editorial-media-bar">
              <figcaption className="editorial-media-caption">
                Ảnh chụp sản phẩm thực tế · <span translate="no">Autodesk Revit 2025</span>
              </figcaption>
            </div>
            <img
              src="/assets/product/real/mcp-server-revit-2025.jpg"
              alt="RevitAPP MCP Server đang chạy trực tiếp trong Autodesk Revit 2025"
              width={1440}
              height={900}
              loading="eager"
              fetchpriority="high"
            />
          </figure>
        </div>
      </section>

      <section className="editorial-evidence" aria-label="Thông số tương thích">
        <div className="editorial-shell editorial-evidence-grid">
          <div className="editorial-facts">
            <div className="editorial-fact-grid">
              <article>
                <h2 translate="no">Revit 2022–2027</h2>
                <p>Tương thích các phiên bản Revit đang triển khai phổ biến.</p>
              </article>
              <article>
                <h2 translate="no">TCVN 5574:2018</h2>
                <p>Bám theo tiêu chuẩn kết cấu bê tông cốt thép Việt Nam hiện hành.</p>
              </article>
              <article>
                <h2><span translate="no">MCP</span> kết nối <span translate="no">AI</span></h2>
                <p>Kết nối <span translate="no">MCP Server</span> để khai thác AI an toàn trong Revit.</p>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section className="home-workflow-section page-shell" id="workflow">
        <div className="home-workflow-grid">
          <div className="home-workflow-intro">
            <h2 className="text-3xl font-extrabold leading-tight tracking-[-0.04em] sm:text-5xl text-balance">Bạn nói điều cần làm. BIMAutomation lo phần lặp lại.</h2>
            <p className="mt-5 max-w-md text-sm leading-7 text-[var(--text-secondary)] sm:text-base">AI không thay quyết định của kỹ sư. Nó giúp biến quyết định đó thành thao tác Revit nhanh, nhất quán và dễ kiểm tra hơn.</p>
            <Link to="/features" className="home-arrow-link mt-7">Khám phá toàn bộ tính năng <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" /></Link>
          </div>
          <div className="home-outcome-list">
            {outcomes.map(({ number, title, description }) => (
              <article key={number} className="border-b border-[var(--line)] py-8 sm:py-9">
                <h3 className="text-xl font-bold tracking-[-0.025em] sm:text-2xl">{title}</h3>
                <p className="mt-3 max-w-xl text-sm leading-7 text-[var(--text-secondary)]">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-dark-section home-plugins-section" id="plugins">
        <div className="page-shell">
          <div className="home-section-heading">
            <h2 className="max-w-3xl text-3xl font-extrabold leading-tight tracking-[-0.04em] sm:text-5xl text-balance">Từ cốt thép đến hồ sơ, trong một hệ công cụ.</h2>
            <p className="max-w-md text-sm leading-7 text-[var(--text-secondary)]">Dùng từng plugin độc lập trên Ribbon hoặc để AI phối hợp nhiều bước cho một mục tiêu hoàn chỉnh.</p>
          </div>
          <div className="home-plugin-index">
            {pluginGroups.map((group, index) => (
              <article key={group.title} className={`home-plugin-card home-plugin-card--${index + 1}`}>
                <div className="aspect-[16/10] overflow-hidden border-b border-[var(--line)] bg-[#0b1320]">
                  <img src={group.image} alt={group.alt} width={1200} height={750} loading="lazy" className="h-full w-full object-cover object-top" />
                </div>
                <div className="p-6 sm:p-7">
                  <h3 className="text-xl font-bold leading-snug tracking-[-0.025em] sm:text-2xl">{group.title}</h3>
                  <p className="mt-2.5 max-w-xl text-sm leading-6 text-[var(--text-secondary)]">{group.description}</p>
                  <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--line-soft)] pt-4">
                    {group.items.map((item) => (
                      <span key={item} className="home-spec-item inline-flex items-center gap-1.5">
                        {item === 'Claude Desktop' && <AiToolIcon tool="claude" size={15} />}
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-faq-section">
        <div className="page-shell home-faq-layout">
          <div>
            <h2 className="text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">Câu hỏi thường gặp</h2>
            <p className="mt-4 max-w-sm text-sm leading-7 text-[var(--text-secondary)]">Cần xem trực tiếp trên một file dự án thực tế? Đội ngũ kỹ thuật có thể demo 1-1 cùng bạn.</p>
            <button type="button" onClick={onOpenConsultation} className="home-arrow-link mt-6">Đặt lịch demo</button>
          </div>
          <div className="border-t border-[var(--line)]">
            {faqs.map((faq, index) => {
              const isOpen = openFaq === index;
              const headingId = `home-faq-heading-${index}`;
              const panelId = `home-faq-${index}`;
              return (
                <article key={faq.q} className="border-b border-[var(--line)]">
                  <h3>
                    <button id={headingId} type="button" onClick={() => setOpenFaq(isOpen ? null : index)} aria-expanded={isOpen} aria-controls={panelId} className="flex min-h-[72px] w-full items-center justify-between gap-6 py-5 text-left text-sm font-bold text-[var(--text-primary)] transition-colors hover:text-[var(--brand)] sm:text-base">
                      <span className="flex items-center gap-3">
                        {faq.q.includes('Codex') && (
                          <span className="hidden shrink-0 items-center gap-1.5 sm:flex" aria-hidden="true">
                            <AiToolIcon tool="codex" size={18} />
                            <AiToolIcon tool="claude" size={18} />
                            <AiToolIcon tool="cursor" size={18} />
                          </span>
                        )}
                        <span>{faq.q}</span>
                      </span>
                      <ChevronDown size={18} strokeWidth={1.8} className={`shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[var(--brand)]' : 'text-[var(--text-muted)]'}`} aria-hidden="true" />
                    </button>
                  </h3>
                  {isOpen && (
                    <div id={panelId} role="region" aria-labelledby={headingId}>
                      <p className="flex max-w-2xl items-start gap-3 pb-6 text-sm leading-7 text-[var(--text-secondary)]">
                        {faq.q.includes('Codex') && (
                          <span className="mt-1 flex shrink-0 items-center gap-1.5 sm:hidden" aria-hidden="true">
                            <AiToolIcon tool="codex" size={16} />
                            <AiToolIcon tool="claude" size={16} />
                            <AiToolIcon tool="cursor" size={16} />
                          </span>
                        )}
                        <span>{faq.a}</span>
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="page-shell home-cta-section">
        <div className="home-final-cta relative overflow-hidden">
          <div className="relative grid gap-12 p-7 sm:p-12 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:p-16">
            <div>
              <h2 className="home-cta-title max-w-2xl text-3xl font-extrabold leading-tight tracking-[-0.045em] sm:text-5xl text-balance">Biến những giờ thao tác lặp thành một workflow có thể tái sử dụng.</h2>
              <p className="home-cta-copy mt-5 max-w-xl text-sm leading-7">Dùng thử đầy đủ tính năng trong 14 ngày hoặc đặt lịch để đội ngũ <span translate="no">BIMAutomation</span> demo trực tiếp trên quy trình của doanh nghiệp bạn.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button type="button" onClick={startTrial} className="home-cta-primary primary-button !min-h-12 !px-6"><Download size={18} strokeWidth={1.8} aria-hidden="true" /> Tải <span translate="no">BIMAutomation</span></button>
                <Link to="/pricing" className="home-cta-secondary inline-flex min-h-12 items-center gap-2 px-6 text-sm font-bold transition-colors">Xem bảng giá</Link>
              </div>
            </div>
            <div className="home-lead-panel p-5 sm:p-6">
              {formSent ? (
                <div className="py-10 text-center" aria-live="polite"><CheckCircle2 size={36} className="mx-auto text-emerald-500" aria-hidden="true" /><h3 className="mt-4 text-lg font-bold">Đã nhận yêu cầu của bạn</h3><p className="mt-2 text-sm text-[var(--text-secondary)]">Đội ngũ <span translate="no">BIMAutomation</span> sẽ sớm liên hệ để trao đổi workflow phù hợp.</p></div>
              ) : (
                <form onSubmit={handleQuickSubmit}>
                  <h3 className="text-lg font-bold">Đăng ký demo 1-1</h3><p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">Dành cho kỹ sư, phòng BIM và doanh nghiệp muốn tối ưu quy trình riêng.</p>
                  <div className="mt-5 grid gap-3">
                    <div>
                      <label className="sr-only" htmlFor="home-lead-name">Họ và tên</label>
                      <input id="home-lead-name" name="name" type="text" autoComplete="name" required value={quickForm.name} onChange={(event) => setQuickForm({ ...quickForm, name: event.target.value })} className="home-dark-input" placeholder="Nguyễn Văn A…" />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="sr-only" htmlFor="home-lead-phone">Số điện thoại</label>
                        <input id="home-lead-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required value={quickForm.phone} onChange={(event) => setQuickForm({ ...quickForm, phone: event.target.value })} className="home-dark-input" placeholder="0912 345 678…" />
                      </div>
                      <div>
                        <label className="sr-only" htmlFor="home-lead-email">Email công việc</label>
                        <input id="home-lead-email" name="email" type="email" autoComplete="email" spellCheck={false} required value={quickForm.email} onChange={(event) => setQuickForm({ ...quickForm, email: event.target.value })} className="home-dark-input" placeholder="ten@congty.vn…" />
                      </div>
                    </div>
                    {formError && (
                      <p role="alert" aria-live="polite" className="text-xs font-medium text-red-600 dark:text-red-400">
                        {formError}
                      </p>
                    )}
                    <button type="submit" disabled={formLoading} className="home-lead-submit mt-1 min-h-12 px-5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60">{formLoading ? 'Đang gửi yêu cầu…' : 'Nhận tư vấn workflow'}</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
