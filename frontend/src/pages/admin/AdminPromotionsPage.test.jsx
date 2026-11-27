import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getPromotion, updatePromotion } = vi.hoisted(() => ({
  getPromotion: vi.fn(),
  updatePromotion: vi.fn(),
}));

vi.mock('../../api/services', () => ({
  adminApi: {
    getPromotion,
    updatePromotion,
  },
}));

import AdminPromotionsPage from './AdminPromotionsPage';

const mockCampaign = {
  id: 'campaign-1',
  name: 'Chương trình ưu đãi ra mắt BIMAutomation',
  banner_text: '🔥 Ưu đãi đặc biệt: Giảm 10% gói 6 tháng & 20% gói 1 năm!',
  is_active: true,
  starts_at: '2026-09-01T00:00:00Z',
  ends_at: '2026-10-01T00:00:00Z',
  discount_rates: { '1': 0, '6': 10, '12': 20 },
  is_currently_active: true,
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminPromotionsPage />
    </QueryClientProvider>
  );
}

describe('AdminPromotionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPromotion.mockResolvedValue(mockCampaign);
    updatePromotion.mockResolvedValue({ ...mockCampaign });
  });

  afterEach(() => cleanup());

  it('renders promotion configuration and preview correctly', async () => {
    renderPage();

    expect(await screen.findByText('Chương trình Ưu đãi')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Chương trình ưu đãi ra mắt BIMAutomation')).toBeInTheDocument();
    expect(screen.getByDisplayValue(/🔥 Ưu đãi đặc biệt/)).toBeInTheDocument();

    // Check Live Preview amounts
    expect(screen.getByText('1.350.000đ')).toBeInTheDocument(); // 6 months 10% off
    expect(screen.getByText('2.400.000đ')).toBeInTheDocument(); // 1 year 20% off
  });

  it('updates promotion settings and shows success feedback', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('Chương trình Ưu đãi');
    const saveButton = screen.getByRole('button', { name: /Lưu cấu hình ưu đãi/i });

    await user.click(saveButton);

    await waitFor(() => expect(updatePromotion).toHaveBeenCalled());
    expect(await screen.findByText(/Đã lưu cấu hình chương trình ưu đãi thành công!/i)).toBeInTheDocument();
  });
});
