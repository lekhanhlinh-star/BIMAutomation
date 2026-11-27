import { describe, expect, it } from 'vitest';
import {
  convertNumberToVietnameseWords,
  formatVnd,
  generateOrderInvoiceHtml,
  generateQuotationHtml,
} from './quotationPdf';

describe('quotationPdf utilities', () => {
  it('converts numbers to Vietnamese words accurately', () => {
    expect(convertNumberToVietnameseWords(250000)).toBe('Hai trăm năm mươi nghìn đồng chẵn');
    expect(convertNumberToVietnameseWords(1350000)).toBe('Một triệu ba trăm năm mươi nghìn đồng chẵn');
    expect(convertNumberToVietnameseWords(2400000)).toBe('Hai triệu bốn trăm nghìn đồng chẵn');
    expect(convertNumberToVietnameseWords(0)).toBe('Không đồng');
    expect(convertNumberToVietnameseWords('2.400.000 đ')).toBe('Hai triệu bốn trăm nghìn đồng chẵn');
  });

  it('formats VND values properly', () => {
    expect(formatVnd(2400000)).toBe('2.400.000 đ');
    expect(formatVnd('2.400.000 đ')).toBe('2.400.000 đ');
    expect(formatVnd(0)).toBe('0 đ');
    expect(formatVnd(null)).toBe('0 đ');
  });

  it('generates order invoice HTML with proper content and bank details', () => {
    const html = generateOrderInvoiceHtml({
      orderCode: 'ORD-TEST-999',
      orderDate: '16/09/2026',
      status: 'PAID',
      customerName: 'Kỹ sư Nguyễn Văn A',
      customerEmail: 'kisu@gmail.com',
      customerCompany: 'Công ty CP Xây dựng Alpha',
      taxId: '0101234567',
      planName: 'Bản quyền RevitAPP - Gói 1 Năm',
      amount: 2400000,
    });

    expect(html).toContain('Bao_Gia_Hoa_Don_ORD-TEST-999.pdf');
    expect(html).toContain('PHIẾU BÁO GIÁ & HÓA ĐƠN ĐƠN HÀNG');
    expect(html).toContain('ORD-TEST-999');
    expect(html).toContain('Kỹ sư Nguyễn Văn A');
    expect(html).toContain('0101234567');
    expect(html).toContain('Hai triệu bốn trăm nghìn đồng chẵn');
    expect(html).toContain('0349603288');
    expect(html).toContain('MB Bank');
    expect(html).toContain('LE KHANH LINH');
    expect(html).toContain('ĐÃ THANH TOÁN (PAID)');
  });

  it('generates standard catalog quotation HTML', () => {
    const html = generateQuotationHtml({
      customerName: 'Khách hàng thử nghiệm',
      customerCompany: 'Tập đoàn Beta',
    });

    expect(html).toContain('BẢNG BÁO GIÁ BẢN QUYỀN REVITAPP');
    expect(html).toContain('Khách hàng thử nghiệm');
    expect(html).toContain('Tập đoàn Beta');
    expect(html).toContain('0349603288');
    expect(html).toContain('MB Bank');
  });
});
