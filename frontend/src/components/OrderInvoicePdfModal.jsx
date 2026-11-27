import React, { useState, useEffect } from 'react';
import {
  Building2,
  CheckCircle2,
  FileCheck2,
  FileText,
  Mail,
  Printer,
  ReceiptText,
  Sparkles,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import AccessibleDialog from './AccessibleDialog';
import {
  generateOrderInvoiceHtml,
  printOrderInvoicePdf,
} from '../utils/quotationPdf';

export default function OrderInvoicePdfModal({ isOpen, onClose, order = null }) {
  const [customerName, setCustomerName] = useState('');
  const [customerCompany, setCustomerCompany] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [taxId, setTaxId] = useState('');
  const [zoom, setZoom] = useState(0.85);
  const [downloading, setDownloading] = useState(false);

  // Sync state when order prop changes
  useEffect(() => {
    if (order) {
      setCustomerName(order.customer || order.customerName || '');
      setCustomerEmail(order.email || order.customerEmail || '');
      setCustomerCompany(order.company || order.customerCompany || '');
      setTaxId(order.taxId || '');
    }
  }, [order]);

  if (!order) return null;

  const invoiceData = {
    orderCode: order.order_code || order.orderCode || order.id || '',
    orderDate: order.date || order.created_at || new Date().toLocaleDateString('vi-VN'),
    status: order.status || 'PAID',
    customerName: customerName.trim() || order.customer || 'Quý Khách hàng',
    customerEmail: customerEmail.trim() || order.email || '',
    customerCompany: customerCompany.trim(),
    taxId: taxId.trim(),
    planName: order.planName || order.plan || 'Bản quyền RevitAPP',
    planDuration: order.duration || (order.plan && order.plan.includes('Năm') ? '12 tháng' : order.plan && order.plan.includes('6 Tháng') ? '6 tháng' : '1 tháng'),
    quantity: order.quantity || 1,
    originalAmount: order.original_amount || order.originalAmount || null,
    amount: order.amount || 0,
    paymentMethod: order.paymentMethod || 'Chuyển khoản MB Bank / VietQR',
    campaignName: order.campaignName || order.campaign || '',
  };

  const handleExport = () => {
    setDownloading(true);
    printOrderInvoicePdf(invoiceData);
    setTimeout(() => setDownloading(false), 1000);
  };

  const previewHtml = generateOrderInvoiceHtml(invoiceData);
  const isPaid = String(order.status).toUpperCase() === 'PAID';

  return (
    <AccessibleDialog
      open={isOpen}
      onClose={onClose}
      title=""
      maxWidth="max-w-6xl"
      panelClassName="!p-0 !max-w-[1240px] !w-[96vw] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl"
      bodyClassName="!mt-0"
    >
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--surface)] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md shadow-emerald-500/20">
            <ReceiptText size={20} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              Phiếu Báo Giá & Hóa Đơn Đơn Hàng (PDF)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Chứng từ điện tử chính thức khổ A4 tích hợp số tiền bằng chữ, mã tài khoản MB Bank và dấu chứng nhận bản quyền.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
            isPaid
              ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : 'bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-400'
          }`}
        >
          <FileCheck2 size={13} /> {isPaid ? 'ĐÃ THANH TOÁN (PAID)' : 'CHỜ THANH TOÁN (PENDING)'}
        </span>
      </div>

      {/* Main Split Studio Container */}
      <div className="flex flex-col lg:flex-row h-[78vh] min-h-[580px] max-h-[820px]">
        {/* Left Sidebar: Controls & VAT Info */}
        <div className="w-full lg:w-[360px] flex-shrink-0 border-r border-[var(--line)] bg-[var(--surface-subtle)] p-5 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Thông tin xuất hóa đơn VAT / Chứng từ
              </span>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Điền hoặc hiệu chỉnh thông tin công ty để cập nhật trực tiếp lên bản in.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Người nhận / Kỹ sư đại diện:
                </label>
                <div className="relative">
                  <User size={15} className="absolute top-3 left-3 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Họ tên người nhận"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] py-2.5 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--brand)] focus:outline-none shadow-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Email nhận bản quyền:
                </label>
                <div className="relative">
                  <Mail size={15} className="absolute top-3 left-3 text-[var(--text-muted)]" />
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Email nhận mã bản quyền"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] py-2.5 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--brand)] focus:outline-none shadow-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Tên công ty / Doanh nghiệp:
                </label>
                <div className="relative">
                  <Building2 size={15} className="absolute top-3 left-3 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={customerCompany}
                    onChange={(e) => setCustomerCompany(e.target.value)}
                    placeholder="Tên công ty / Đơn vị"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] py-2.5 pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--brand)] focus:outline-none shadow-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Mã số thuế (MST nếu có):
                </label>
                <div className="relative">
                  <ReceiptText size={15} className="absolute top-3 left-3 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder="Mã số thuế doanh nghiệp"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] py-2.5 pr-3 pl-9 text-xs font-mono text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--brand)] focus:outline-none shadow-xs"
                  />
                </div>
              </div>
            </div>

            {/* Quick Order Stats */}
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Mã đơn:</span>
                <span className="font-mono font-bold text-[var(--brand)]">{invoiceData.orderCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Gói dịch vụ:</span>
                <span className="font-bold text-[var(--text-primary)]">{invoiceData.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Thành tiền:</span>
                <span className="font-mono font-bold text-emerald-600">{order.amount}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 space-y-2.5 border-t border-[var(--line)]">
            <button
              type="button"
              onClick={handleExport}
              disabled={downloading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold text-sm py-3 px-4 shadow-lg shadow-blue-500/25 transition-all cursor-pointer disabled:opacity-50"
            >
              <Printer size={17} /> {downloading ? 'Đang tạo bản in...' : 'In / Tải file PDF (A4)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full secondary-button justify-center font-bold text-xs py-2"
            >
              Đóng cửa sổ
            </button>
          </div>
        </div>

        {/* Right Canvas: Executive A4 Document Studio */}
        <div className="flex-1 flex flex-col bg-slate-900 overflow-hidden relative">
          {/* Document Canvas Toolbar */}
          <div className="bg-slate-800/90 backdrop-blur-md px-4 py-2 border-b border-slate-700/60 flex items-center justify-between text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <FileText size={14} className="text-emerald-400" />
              <span className="font-mono text-white font-semibold text-[11px] truncate max-w-[240px]">
                Bao_Gia_Hoa_Don_{invoiceData.orderCode}.pdf
              </span>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-slate-700/80 text-[10px] text-slate-300 font-mono">
                A4 (210 × 297 mm)
              </span>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1.5 bg-slate-950/60 rounded-lg p-1 border border-slate-700/60">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
                className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
                title="Thu nhỏ"
              >
                <ZoomOut size={14} />
              </button>
              <span className="font-mono text-[11px] font-bold px-1.5 text-slate-200">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.2, Number((z + 0.1).toFixed(2))))}
                className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
                title="Phóng to"
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                onClick={() => setZoom(0.85)}
                className="ml-1 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
                title="Vừa màn hình"
              >
                Fit
              </button>
            </div>
          </div>

          {/* Document Canvas Viewport */}
          <div className="flex-1 overflow-auto p-4 sm:p-8 flex justify-center items-start bg-[#0a0f1d]">
            <div
              className="bg-white rounded-xs shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8)] ring-1 ring-white/10 transition-transform duration-200 origin-top overflow-hidden"
              style={{
                width: '794px',
                minHeight: '1123px',
                transform: `scale(${zoom})`,
                marginBottom: `${(1123 * (zoom - 1))}px`,
              }}
            >
              <iframe
                title="Bản xem trước Báo giá & Hóa đơn PDF A4"
                srcDoc={previewHtml}
                className="w-[794px] h-[1123px] border-0 block"
              />
            </div>
          </div>
        </div>
      </div>
    </AccessibleDialog>
  );
}
