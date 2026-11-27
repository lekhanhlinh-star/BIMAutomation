/**
 * BIMAutomation Official Quotation PDF Generator
 * Renders executive-grade corporate A4 quotation document with vector precision.
 */

export function generateQuotationHtml({
  customerName = 'Quý Khách hàng / Quý Doanh nghiệp',
  customerCompany = '',
  quoteCode = '',
  dateStr = '',
  validUntilStr = '',
  plans = [],
  isPromoActive = false,
  campaignName = '',
}) {
  const code = quoteCode || `BA-BG-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
  const today = dateStr || new Date().toLocaleDateString('vi-VN');
  
  const validUntil = validUntilStr || (() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toLocaleDateString('vi-VN');
  })();

  const customerDisplay = customerCompany 
    ? `${customerCompany} ${customerName ? `(Người nhận: ${customerName})` : ''}` 
    : (customerName || 'Quý Khách hàng / Quý Doanh nghiệp');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Bao_Gia_BIMAutomation_RevitAPP_${code}.pdf</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 14mm 12mm 14mm;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: 'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.45;
      font-size: 11px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .quote-page {
      width: 100%;
      max-width: 100%;
      margin: 0 auto;
      padding: 0;
    }
    /* Header */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f4fd7;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .brand-block {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .logo-box {
      width: 44px;
      height: 44px;
      border-radius: 8px;
      background: #0f4fd7;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 18px;
      letter-spacing: -0.05em;
    }
    .brand-text h1 {
      font-size: 18px;
      font-weight: 800;
      color: #0a2540;
      letter-spacing: -0.02em;
      line-height: 1.1;
    }
    .brand-text p {
      font-size: 10px;
      color: #475569;
      margin-top: 2px;
      font-weight: 500;
    }
    .company-meta {
      text-align: right;
      font-size: 9.5px;
      color: #475569;
      line-height: 1.4;
    }
    .company-meta strong {
      color: #0f172a;
      font-size: 10.5px;
    }

    /* Title Block */
    .title-banner {
      text-align: center;
      margin-bottom: 14px;
      padding: 8px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
    }
    .title-banner h2 {
      font-size: 15px;
      font-weight: 800;
      color: #0f4fd7;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .title-banner p {
      font-size: 10px;
      color: #64748b;
      margin-top: 2px;
    }

    /* Meta Info Grid */
    .info-grid {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 10px;
      margin-bottom: 14px;
      background: #f1f5f9;
      border-radius: 6px;
      padding: 10px 12px;
      font-size: 10px;
    }
    .info-row {
      display: flex;
      margin-bottom: 4px;
    }
    .info-row:last-child {
      margin-bottom: 0;
    }
    .info-label {
      width: 120px;
      color: #64748b;
      font-weight: 600;
      flex-shrink: 0;
    }
    .info-value {
      color: #0f172a;
      font-weight: 700;
    }

    /* Section Title */
    .section-title {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #0f4fd7;
      border-left: 3px solid #0f4fd7;
      padding-left: 6px;
      margin: 12px 0 6px 0;
    }

    /* Tables */
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      font-size: 10px;
    }
    th {
      background: #0f4fd7;
      color: #ffffff;
      font-weight: 700;
      text-align: left;
      padding: 7px 10px;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }
    th.text-center, td.text-center { text-align: center; white-space: nowrap; }
    th.text-right, td.text-right { text-align: right; white-space: nowrap; }
    td {
      padding: 7px 10px;
      border-bottom: 1px solid #e2e8f0;
      color: #1e293b;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
    }
    .badge-discount {
      display: inline-block;
      background: #fee2e2;
      color: #dc2626;
      font-size: 9px;
      font-weight: 800;
      padding: 1px 5px;
      border-radius: 4px;
    }
    .badge-popular {
      display: inline-block;
      background: #dbeafe;
      color: #1d4ed8;
      font-size: 8.5px;
      font-weight: 700;
      padding: 1px 4px;
      border-radius: 3px;
      margin-left: 4px;
    }
    .price-final {
      font-weight: 800;
      color: #0f4fd7;
      font-family: 'JetBrains Mono', monospace;
    }
    .price-orig {
      text-decoration: line-through;
      color: #94a3b8;
      font-size: 9px;
      margin-right: 4px;
      font-family: 'JetBrains Mono', monospace;
    }

    /* Features Grid */
    .features-box {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 10px;
      margin-bottom: 12px;
      font-size: 9.5px;
    }
    .feature-item {
      display: flex;
      align-items: flex-start;
      gap: 5px;
      color: #334155;
    }
    .feature-check {
      color: #059669;
      font-weight: 800;
      flex-shrink: 0;
    }

    /* Payment & Signature Grid */
    .bottom-grid {
      display: grid;
      grid-template-columns: 1.3fr 1fr;
      gap: 12px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
    }
    .payment-box {
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 9.5px;
    }
    .payment-box h4 {
      font-size: 10px;
      font-weight: 800;
      color: #0f4fd7;
      margin-bottom: 4px;
      text-transform: uppercase;
    }
    .signature-box {
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      font-size: 9.5px;
    }
    .signature-seal {
      margin-top: 6px;
      border: 2px solid #059669;
      color: #059669;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      display: inline-block;
      background: #ecfdf5;
    }
    .footer-note {
      text-align: center;
      margin-top: 10px;
      padding-top: 6px;
      border-top: 1px dashed #cbd5e1;
      font-size: 8.5px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="quote-page">
    <!-- Header -->
    <div class="header">
      <div class="brand-block">
        <div class="logo-box">BA</div>
        <div class="brand-text">
          <h1>BIMAUTOMATION</h1>
          <p>Hệ sinh thái Tự động hóa Thiết kế & AI Revit</p>
        </div>
      </div>
      <div class="company-meta">
        <strong>CÔNG NGHỆ BIMAUTOMATION SOLUTIONS</strong><br />
        Hotline / Zalo Hỗ trợ: <strong>0904 885 833</strong><br />
        Email: <strong>hotro@bimautomation.vn</strong><br />
        Website: <strong>https://bimautomation.solutions</strong>
      </div>
    </div>

    <!-- Title -->
    <div class="title-banner">
      <h2>BẢNG BÁO GIÁ BẢN QUYỀN REVITAPP</h2>
      <p>Bộ công cụ Tự động hóa Bố trí Thép & Triển khai Bản vẽ Revit tích hợp 57 AI & MCP Tools</p>
    </div>

    <!-- Meta Info -->
    <div class="info-grid">
      <div>
        <div class="info-row">
          <span class="info-label">Kính gửi:</span>
          <span class="info-value">${customerDisplay}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Sản phẩm:</span>
          <span class="info-value">Bản quyền RevitAPP (Tab Ribbon LDL-STRUCTURAL)</span>
        </div>
        <div class="info-row">
          <span class="info-label">Phiên bản hỗ trợ:</span>
          <span class="info-value">Autodesk Revit 2022, 2023, 2024, 2025, 2026, 2027</span>
        </div>
      </div>
      <div>
        <div class="info-row">
          <span class="info-label">Mã báo giá:</span>
          <span class="info-value">${code}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Ngày phát hành:</span>
          <span class="info-value">${today}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Hiệu lực báo giá:</span>
          <span class="info-value">${validUntil}</span>
        </div>
      </div>
    </div>

    <!-- Section 1: Standard & Promo Pricing -->
    <div class="section-title">
      1. Bảng giá bản quyền cá nhân & doanh nghiệp ${isPromoActive ? '(Đang áp dụng ưu đãi)' : ''}
    </div>
    <table>
      <thead>
        <tr>
          <th>Gói Bản Quyền</th>
          <th class="text-center">Thời Hạn</th>
          <th class="text-right">Đơn Giá / Tháng</th>
          <th class="text-right">Giá Gốc Chuẩn</th>
          <th class="text-center">Mức Giảm</th>
          <th class="text-right">Thành Tiền</th>
          <th class="text-right">Tiết Kiệm</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Gói 1 Tháng</strong> (Linh hoạt theo dự án)</td>
          <td class="text-center">1 tháng</td>
          <td class="text-right">250.000 đ</td>
          <td class="text-right">250.000 đ</td>
          <td class="text-center">0%</td>
          <td class="text-right"><strong class="price-final">250.000 đ</strong></td>
          <td class="text-right text-slate-400">—</td>
        </tr>
        <tr>
          <td>
            <strong>Gói 6 Tháng</strong> (Tiến độ dự án)
            <span class="badge-popular">Khuyên dùng</span>
          </td>
          <td class="text-center">6 tháng</td>
          <td class="text-right">225.000 đ</td>
          <td class="text-right">1.500.000 đ</td>
          <td class="text-center"><span class="badge-discount">-10%</span></td>
          <td class="text-right"><strong class="price-final">1.350.000 đ</strong></td>
          <td class="text-right font-semibold text-emerald-600">150.000 đ</td>
        </tr>
        <tr>
          <td>
            <strong>Gói 1 Năm</strong> (12 tháng - Tiết kiệm nhất)
            <span class="badge-popular">Tối ưu nhất</span>
          </td>
          <td class="text-center">12 tháng</td>
          <td class="text-right">200.000 đ</td>
          <td class="text-right">3.000.000 đ</td>
          <td class="text-center"><span class="badge-discount">-20%</span></td>
          <td class="text-right"><strong class="price-final">2.400.000 đ</strong></td>
          <td class="text-right font-semibold text-emerald-600">600.000 đ</td>
        </tr>
      </tbody>
    </table>

    <!-- Section 2: Student Pricing -->
    <div class="section-title">2. Chính sách ưu đãi sinh viên khối xây dựng / kiến trúc (Giảm 30%)</div>
    <table>
      <thead>
        <tr>
          <th>Gói Sinh Viên</th>
          <th class="text-center">Thời Hạn</th>
          <th class="text-right">Đơn Giá / Tháng</th>
          <th class="text-right">Giá Gốc Chuẩn</th>
          <th class="text-center">Mức Giảm</th>
          <th class="text-right">Thành Tiền</th>
          <th class="text-right">Tiết Kiệm Tổng</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Sinh viên — 1 Tháng</td>
          <td class="text-center">1 tháng</td>
          <td class="text-right">175.000 đ</td>
          <td class="text-right">250.000 đ</td>
          <td class="text-center"><span class="badge-discount">-30%</span></td>
          <td class="text-right"><strong class="price-final">175.000 đ</strong></td>
          <td class="text-right">75.000 đ</td>
        </tr>
        <tr>
          <td>Sinh viên — 6 Tháng (Làm đồ án tốt nghiệp)</td>
          <td class="text-center">6 tháng</td>
          <td class="text-right">148.750 đ</td>
          <td class="text-right">1.500.000 đ</td>
          <td class="text-center"><span class="badge-discount">-30%</span></td>
          <td class="text-right"><strong class="price-final">892.500 đ</strong></td>
          <td class="text-right font-semibold text-emerald-600">607.500 đ</td>
        </tr>
        <tr>
          <td>Sinh viên — 1 Năm (Tiết kiệm cao nhất)</td>
          <td class="text-center">12 tháng</td>
          <td class="text-right">140.000 đ</td>
          <td class="text-right">3.000.000 đ</td>
          <td class="text-center"><span class="badge-discount">-30%</span></td>
          <td class="text-right"><strong class="price-final">1.680.000 đ</strong></td>
          <td class="text-right font-semibold text-emerald-600">1.320.000 đ</td>
        </tr>
      </tbody>
    </table>
    <p style="font-size: 8.5px; color: #64748b; margin-top: -4px; margin-bottom: 14px;">
      * Điều kiện áp dụng Sinh viên: Đăng ký tài khoản bằng email sinh viên (@*.edu.vn) hoặc chụp ảnh thẻ sinh viên gửi xác nhận qua Hotline/Zalo.
    </p>

    <!-- Bottom: Payment Info & Stamp -->
    <div class="bottom-grid">
      <div class="payment-box">
        <h4>Thông tin thanh toán & Xuất hóa đơn VAT</h4>
        <div style="line-height: 1.5;">
          • Ngân hàng: <strong>Ngân hàng Quân Đội (MB Bank)</strong><br />
          • Số tài khoản: <strong style="font-family: monospace; font-size: 11px; color: #0f4fd7;">0349603288</strong><br />
          • Chủ tài khoản: <strong>LE KHANH LINH</strong><br />
          • Cổng VietQR tự động: Kích hoạt License ngay lập tức trong 30 giây.<br />
          • Hóa đơn VAT: Hỗ trợ xuất hóa đơn điện tử GTGT hợp lệ cho Doanh nghiệp.
        </div>
      </div>

      <div class="signature-box">
        <strong>ĐẠI DIỆN ĐƠN VỊ PHÁT HÀNH</strong>
        <p style="color: #64748b; font-size: 8.5px;">BIMAutomation Solutions</p>
        <div class="signature-seal">
          ✓ CERTIFIED & VERIFIED<br />BIMAUTOMATION OFFICIAL
        </div>
        <p style="margin-top: 6px; font-weight: 700; color: #0f172a;">Lê Khánh Linh</p>
      </div>
    </div>

    <div class="footer-note">
      Báo giá có giá trị trong 30 ngày kể từ ngày ban hành. Mọi thắc mắc vui lòng liên hệ Hotline/Zalo: 0904 885 833 để được giải đáp tức thì.
    </div>
  </div>
</body>
</html>`;
}

/**
 * Converts numeric VND amount into natural Vietnamese words
 * e.g. 2400000 -> "Hai triệu bốn trăm nghìn đồng chẵn"
 */
export function convertNumberToVietnameseWords(amount) {
  if (!amount && amount !== 0) return 'Không đồng';
  const num = parseInt(String(amount).replace(/[^0-9]/g, ''), 10);
  if (isNaN(num) || num === 0) return 'Không đồng';

  const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

  function readTriple(c, b, a, showZeroHundred) {
    let res = '';
    if (c !== 0 || showZeroHundred) {
      res += digits[c] + ' trăm ';
      if (b === 0 && a !== 0) res += 'lẻ ';
    }
    if (b !== 0 && b !== 1) {
      res += digits[b] + ' mươi ';
    }
    if (b === 1) res += 'mười ';
    switch (a) {
      case 1:
        if (b > 1) res += 'mốt';
        else res += digits[a];
        break;
      case 5:
        if (b > 0) res += 'lăm';
        else res += digits[a];
        break;
      default:
        if (a !== 0) res += digits[a];
        break;
    }
    return res.trim();
  }

  const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];
  const groups = [];
  let temp = num;
  while (temp > 0) {
    groups.push(temp % 1000);
    temp = Math.floor(temp / 1000);
  }

  const words = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const val = groups[i];
    if (val === 0) continue;
    const c = Math.floor(val / 100);
    const b = Math.floor((val % 100) / 10);
    const a = val % 10;
    const showZeroHundred = i < groups.length - 1;
    const text = readTriple(c, b, a, showZeroHundred);
    if (text) {
      words.push(text + ' ' + units[i]);
    }
  }

  let result = words.join(' ').replace(/\s+/g, ' ').trim();
  if (!result) return 'Không đồng';
  result = result.charAt(0).toUpperCase() + result.slice(1) + ' đồng chẵn';
  return result;
}

/**
 * Format currency number or string to standard Vietnamese VND display
 */
export function formatVnd(val) {
  if (val === null || val === undefined || val === '') return '0 đ';
  if (typeof val === 'string' && val.includes('đ')) return val;
  const num = parseInt(String(val).replace(/[^0-9]/g, ''), 10);
  if (isNaN(num)) return String(val);
  return `${num.toLocaleString('vi-VN')} đ`;
}

/**
 * Generates an executive-grade Order Quotation & Proforma Invoice HTML
 */
export function generateOrderInvoiceHtml({
  orderCode = '',
  orderDate = '',
  status = 'PAID',
  customerName = '',
  customerEmail = '',
  customerCompany = '',
  taxId = '',
  planName = 'Bản quyền RevitAPP',
  planDuration = '',
  quantity = 1,
  originalAmount = null,
  amount = 0,
  paymentMethod = 'Chuyển khoản MB Bank / VietQR',
  campaignName = '',
}) {
  const code = orderCode || `BA-ORD-${Date.now().toString().slice(-6)}`;
  const dateStr = orderDate || new Date().toLocaleDateString('vi-VN');
  
  const rawNum = typeof amount === 'number' ? amount : parseInt(String(amount).replace(/[^0-9]/g, ''), 10) || 0;
  const rawOrigNum = originalAmount 
    ? (typeof originalAmount === 'number' ? originalAmount : parseInt(String(originalAmount).replace(/[^0-9]/g, ''), 10) || rawNum)
    : rawNum;
  const discountAmount = Math.max(0, rawOrigNum - rawNum);

  const wordsText = convertNumberToVietnameseWords(rawNum);
  const formattedAmount = formatVnd(rawNum);
  const formattedOriginalAmount = formatVnd(rawOrigNum);
  const formattedDiscount = discountAmount > 0 ? `-${formatVnd(discountAmount)}` : '0 đ';

  const isPaid = String(status).toUpperCase() === 'PAID';
  const statusLabel = isPaid ? 'ĐÃ THANH TOÁN (PAID)' : 'CHỜ THANH TOÁN (PENDING)';
  const statusBadgeStyle = isPaid
    ? 'background: #dcfce7; color: #15803d; border: 1px solid #86efac;'
    : 'background: #fef3c7; color: #b45309; border: 1px solid #fde68a;';

  const customerDisplay = customerName || 'Quý Khách hàng';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Bao_Gia_Hoa_Don_${code}.pdf</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 14mm 12mm 14mm;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: 'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.45;
      font-size: 11px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .invoice-page {
      width: 100%;
      max-width: 100%;
      margin: 0 auto;
      padding: 0;
    }
    /* Header */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f4fd7;
      padding-bottom: 12px;
      margin-bottom: 12px;
    }
    .brand-block {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .logo-box {
      width: 44px;
      height: 44px;
      border-radius: 8px;
      background: #0f4fd7;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 18px;
      letter-spacing: -0.05em;
    }
    .brand-text h1 {
      font-size: 18px;
      font-weight: 800;
      color: #0a2540;
      letter-spacing: -0.02em;
      line-height: 1.1;
    }
    .brand-text p {
      font-size: 10px;
      color: #475569;
      margin-top: 2px;
      font-weight: 500;
    }
    .company-meta {
      text-align: right;
      font-size: 9.5px;
      color: #475569;
      line-height: 1.4;
    }
    .company-meta strong {
      color: #0f172a;
      font-size: 10.5px;
    }

    /* Title */
    .title-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      padding: 10px 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
    }
    .title-banner h2 {
      font-size: 15px;
      font-weight: 800;
      color: #0f4fd7;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .title-banner p {
      font-size: 10px;
      color: #64748b;
      margin-top: 2px;
    }
    .status-badge {
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.04em;
    }

    /* Meta Info Grid */
    .info-grid {
      display: grid;
      grid-template-columns: 1.2fr 1fr;
      gap: 12px;
      margin-bottom: 14px;
      background: #f1f5f9;
      border-radius: 6px;
      padding: 10px 14px;
      font-size: 10px;
    }
    .info-row {
      display: flex;
      margin-bottom: 4px;
    }
    .info-row:last-child {
      margin-bottom: 0;
    }
    .info-label {
      width: 125px;
      color: #64748b;
      font-weight: 600;
      flex-shrink: 0;
    }
    .info-value {
      color: #0f172a;
      font-weight: 700;
    }

    /* Section title */
    .section-title {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #0f4fd7;
      border-left: 3px solid #0f4fd7;
      padding-left: 6px;
      margin: 10px 0 6px 0;
    }

    /* Tables */
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      font-size: 10px;
    }
    th {
      background: #0f4fd7;
      color: #ffffff;
      font-weight: 700;
      text-align: left;
      padding: 7px 10px;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }
    th.text-center, td.text-center { text-align: center; white-space: nowrap; }
    th.text-right, td.text-right { text-align: right; white-space: nowrap; }
    td {
      padding: 7px 10px;
      border-bottom: 1px solid #e2e8f0;
      color: #1e293b;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
    }

    /* Total Summary Box */
    .summary-box {
      margin-left: auto;
      width: 320px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 12px;
      font-size: 10px;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      margin-bottom: 4px;
    }
    .summary-row.final {
      border-top: 1.5px solid #0f4fd7;
      padding-top: 5px;
      margin-top: 5px;
      font-size: 12px;
      font-weight: 800;
      color: #0f4fd7;
    }

    /* Amount in words banner */
    .words-banner {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 14px;
      font-size: 10.5px;
    }
    .words-banner strong {
      color: #1d4ed8;
      font-weight: 800;
    }

    /* Features Grid */
    .features-box {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 10px;
      margin-bottom: 12px;
      font-size: 9.5px;
    }
    .feature-item {
      display: flex;
      align-items: flex-start;
      gap: 5px;
      color: #334155;
    }
    .feature-check {
      color: #10b981;
      font-weight: 800;
    }

    /* Bottom Grid */
    .bottom-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 12px;
      margin-top: 10px;
    }
    .payment-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
      font-size: 9.5px;
    }
    .payment-box h4 {
      font-size: 10px;
      font-weight: 800;
      color: #0f4fd7;
      text-transform: uppercase;
      margin-bottom: 5px;
    }
    .signature-box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px;
      text-align: center;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 105px;
    }
    .signature-seal {
      display: inline-block;
      margin: 4px auto;
      padding: 4px 12px;
      border: 1.5px dashed #0f4fd7;
      border-radius: 4px;
      color: #0f4fd7;
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 0.05em;
      background: #eff6ff;
    }

    .footer-note {
      text-align: center;
      margin-top: 10px;
      padding-top: 6px;
      border-top: 1px dashed #cbd5e1;
      font-size: 8.5px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="invoice-page">
    <!-- Header -->
    <div class="header">
      <div class="brand-block">
        <div class="logo-box">BA</div>
        <div class="brand-text">
          <h1>BIMAUTOMATION</h1>
          <p>Hệ sinh thái Tự động hóa Thiết kế & AI Revit</p>
        </div>
      </div>
      <div class="company-meta">
        <strong>CÔNG NGHỆ BIMAUTOMATION SOLUTIONS</strong><br />
        Hotline / Zalo: <strong>0904 885 833</strong><br />
        Email: <strong>hotro@bimautomation.vn</strong><br />
        Website: <strong>https://bimautomation.solutions</strong>
      </div>
    </div>

    <!-- Title Banner -->
    <div class="title-banner">
      <div>
        <h2>PHIẾU BÁO GIÁ & HÓA ĐƠN ĐƠN HÀNG</h2>
        <p>Bản quyền phần mềm RevitAPP (Add-in Ribbon LDL-STRUCTURAL)</p>
      </div>
      <div class="status-badge" style="${statusBadgeStyle}">
        ${statusLabel}
      </div>
    </div>

    <!-- Meta Info -->
    <div class="info-grid">
      <div>
        <div class="info-row">
          <span class="info-label">Khách hàng / Đơn vị:</span>
          <span class="info-value">${customerCompany ? `${customerCompany} - ${customerDisplay}` : customerDisplay}</span>
        </div>
        ${taxId ? `
        <div class="info-row">
          <span class="info-label">Mã số thuế (MST):</span>
          <span class="info-value font-mono">${taxId}</span>
        </div>` : ''}
        <div class="info-row">
          <span class="info-label">Email nhận bản quyền:</span>
          <span class="info-value">${customerEmail || 'Theo tài khoản đặt hàng'}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Phương thức:</span>
          <span class="info-value">${paymentMethod}</span>
        </div>
      </div>
      <div>
        <div class="info-row">
          <span class="info-label">Mã đơn hàng:</span>
          <span class="info-value font-mono" style="color: #0f4fd7;">${code}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Ngày tạo đơn:</span>
          <span class="info-value">${dateStr}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Hiệu lực báo giá:</span>
          <span class="info-value">30 ngày kể từ ngày tạo</span>
        </div>
        <div class="info-row">
          <span class="info-label">Phiên bản Revit:</span>
          <span class="info-value">Autodesk Revit 2022 – 2027</span>
        </div>
      </div>
    </div>

    <!-- Order Items Table -->
    <div class="section-title">Chi tiết sản phẩm & dịch vụ bản quyền</div>
    <table>
      <thead>
        <tr>
          <th style="width: 32px;" class="text-center">STT</th>
          <th>Sản Phẩm / Dịch Vụ</th>
          <th class="text-center">Số Lượng</th>
          <th class="text-right">Đơn Giá Gốc</th>
          <th class="text-center">Ưu Đãi / Khuyến Mãi</th>
          <th class="text-right">Thành Tiền</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="text-center">1</td>
          <td>
            <strong>${planName}</strong>
            ${planDuration ? `<div style="color: #64748b; font-size: 9px;">Thời hạn: ${planDuration}</div>` : ''}
            <div style="color: #64748b; font-size: 9px;">Bộ công cụ tự động hóa bố trí thép dầm, cột, móng, sàn và triển khai bản vẽ shopdrawing</div>
          </td>
          <td class="text-center font-bold">${quantity} máy</td>
          <td class="text-right font-mono">${formattedOriginalAmount}</td>
          <td class="text-center">
            ${discountAmount > 0 
              ? `<span style="background: #fee2e2; color: #dc2626; padding: 1px 6px; border-radius: 3px; font-weight: 800; font-size: 9px;">${formattedDiscount} ${campaignName ? `(${campaignName})` : ''}</span>` 
              : '<span style="color: #94a3b8;">0%</span>'}
          </td>
          <td class="text-right font-mono" style="font-weight: 800; color: #0f4fd7; font-size: 11.5px;">${formattedAmount}</td>
        </tr>
      </tbody>
    </table>

    <!-- Summary Box -->
    <div class="summary-box">
      <div class="summary-row">
        <span>Tổng giá trị gốc:</span>
        <span class="font-mono">${formattedOriginalAmount}</span>
      </div>
      ${discountAmount > 0 ? `
      <div class="summary-row" style="color: #dc2626;">
        <span>Giảm trừ khuyến mại:</span>
        <span class="font-mono">${formattedDiscount}</span>
      </div>` : ''}
      <div class="summary-row">
        <span>Thuế GTGT / Phí dịch vụ:</span>
        <span style="color: #15803d; font-weight: 600;">Đã bao gồm</span>
      </div>
      <div class="summary-row final">
        <span>TỔNG CỘNG THANH TOÁN:</span>
        <span class="font-mono">${formattedAmount}</span>
      </div>
    </div>

    <!-- Amount in words -->
    <div class="words-banner" style="margin-bottom: 20px;">
      Số tiền viết bằng chữ: <strong>${wordsText}</strong>
    </div>

    <!-- Bottom: Payment Info & Seal -->
    <div class="bottom-grid">
      <div class="payment-box">
        <h4>Thông tin thanh toán qua Ngân hàng</h4>
        <div style="line-height: 1.55;">
          • Ngân hàng: <strong>Ngân hàng Quân Đội (MB Bank)</strong><br />
          • Số tài khoản: <strong style="font-family: monospace; font-size: 11px; color: #0f4fd7;">0349603288</strong><br />
          • Chủ tài khoản: <strong>LE KHANH LINH</strong><br />
          • Cú pháp chuyển khoản: <strong style="font-family: monospace; color: #0f4fd7; background: #e0e7ff; padding: 1px 4px; border-radius: 3px;">BA ${code}</strong><br />
          • Ghi chú: Xuất hóa đơn GTGT điện tử hợp lệ cho doanh nghiệp khi có yêu cầu.
        </div>
      </div>

      <div class="signature-box">
        <div>
          <strong style="font-size: 10px;">ĐẠI DIỆN ĐƠN VỊ PHÁT HÀNH</strong>
          <p style="color: #64748b; font-size: 8.5px;">BIMAutomation Solutions</p>
        </div>
        <div class="signature-seal">
          ✓ CERTIFIED & VERIFIED<br />BIMAUTOMATION OFFICIAL
        </div>
        <div>
          <p style="font-weight: 700; color: #0f172a; font-size: 10px;">Lê Khánh Linh</p>
        </div>
      </div>
    </div>

    <div class="footer-note">
      Báo giá & hóa đơn có giá trị lưu hành và đối chiếu nội bộ. Mọi thắc mắc vui lòng liên hệ Hotline/Zalo: 0904 885 833 để được giải đáp.
    </div>
  </div>
</body>
</html>`;
}

/**
 * Triggers clean print-to-PDF dialog for Order Invoice with vector quality
 */
export function printOrderInvoicePdf(data = {}) {
  const html = generateOrderInvoiceHtml(data);
  const printWindow = window.open('', '_blank', 'width=840,height=900');

  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();

    setTimeout(() => {
      printWindow.print();
    }, 400);
    return true;
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => {
      document.body.removeChild(iframe);
    }, 2000);
  }, 400);

  return true;
}

/**
 * Triggers clean print-to-PDF dialog with vector quality
 */
export function printQuotationPdf(data = {}) {
  const html = generateQuotationHtml(data);
  const printWindow = window.open('', '_blank', 'width=840,height=900');
  
  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    
    // Give time for styles & fonts to render then trigger print
    setTimeout(() => {
      printWindow.print();
    }, 400);
    return true;
  }

  // Fallback if pop-up blocked: use hidden iframe
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => {
      document.body.removeChild(iframe);
    }, 2000);
  }, 400);

  return true;
}
