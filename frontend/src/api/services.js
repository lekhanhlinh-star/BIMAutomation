import { axiosClient } from './axiosClient';

export const formatAdminDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  const parts = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    hourCycle: 'h23',
  }).formatToParts(date);
  const getPart = (type) => parts.find((part) => part.type === type)?.value || '';

  return `${getPart('day')}/${getPart('month')}/${getPart('year')} ${getPart('hour')}:${getPart('minute')}`;
};

export const formatPlanName = (planName) => {
  if (!planName) return 'Gói cá nhân tháng';
  const lower = String(planName).toLowerCase().trim();
  if (lower.includes('năm') || lower.includes('annual') || lower.includes('year') || lower === '12') {
    return 'Gói cá nhân năm';
  }
  if (lower.includes('6') || lower.includes('semi-annual')) {
    return 'Gói cá nhân 6 tháng';
  }
  if (lower.includes('trial') || lower.includes('thử') || lower.includes('14')) {
    return 'Dùng thử 14 ngày';
  }
  if (lower.includes('tháng') || lower.includes('monthly') || lower.includes('standard') || lower.includes('bimautomation') || lower === '1' || lower === 'pro') {
    return 'Gói cá nhân tháng';
  }
  return planName;
};

export const getPlanPresentation = (durationMonthsOrPlan) => {
  let duration = typeof durationMonthsOrPlan === 'number' ? durationMonthsOrPlan : durationMonthsOrPlan?.duration_months;
  let name = typeof durationMonthsOrPlan === 'object' ? durationMonthsOrPlan?.name : null;

  if (name?.toLowerCase().includes('trial') || name?.toLowerCase().includes('dùng thử') || duration === 0) {
    return {
      name: 'Dùng thử 14 ngày',
      period: '/ 14 ngày',
      description: 'Dùng trọn bộ BIMAutomation trên công việc thật trước khi quyết định.',
      features: [
        'Toàn bộ plugin và workflow AI',
        'Không cần thẻ thanh toán',
        'Tương thích Revit 2022–2027',
        'Hỗ trợ cài đặt ban đầu'
      ],
      isPopular: false,
    };
  }

  if (name?.toLowerCase().includes('6 tháng') || name?.toLowerCase().includes('semi-annual') || duration === 6) {
    return {
      name: 'Gói cá nhân 6 tháng',
      period: '/ 6 tháng',
      description: 'Lựa chọn lý tưởng cho các dự án trung hạn với chi phí tối ưu.',
      features: [
        'Toàn bộ plugin BIMAutomation',
        'Kết nối Codex, Claude và Cursor',
        'Ưu tiên giải đáp kỹ thuật',
        'Đổi máy làm việc linh hoạt'
      ],
      isPopular: false,
    };
  }

  if (name?.toLowerCase().includes('tháng') || name?.toLowerCase().includes('monthly') || duration === 1 || name?.toLowerCase() === 'standard') {
    return {
      name: 'Gói cá nhân tháng',
      period: '/ tháng',
      description: 'Toàn bộ BIMAutomation với lựa chọn thanh toán linh hoạt theo tháng.',
      features: [
        'Toàn bộ plugin BIMAutomation',
        'Kết nối Codex, Claude và Cursor',
        'Cập nhật tính năng trong thời hạn',
        'Đổi máy làm việc linh hoạt'
      ],
      isPopular: false,
    };
  }

  if (name?.toLowerCase().includes('năm') || name?.toLowerCase().includes('annual') || duration === 12) {
    return {
      name: 'Gói cá nhân năm',
      period: '/ năm',
      description: 'Trọn bộ BIMAutomation cả năm với chi phí tốt hơn cho người dùng thường xuyên.',
      features: [
        'Mọi quyền lợi của gói tháng',
        'Tiết kiệm tương đương 2 tháng',
        'Ưu tiên hỗ trợ qua Zalo',
        'Nhận các bản cập nhật mới'
      ],
      isPopular: true,
    };
  }

  return {
    name: 'Gói cá nhân tháng',
    period: '/ tháng',
    description: 'Toàn bộ BIMAutomation với lựa chọn thanh toán linh hoạt theo tháng.',
    features: [
      'Toàn bộ plugin BIMAutomation',
      'Kết nối Codex, Claude và Cursor',
      'Cập nhật tính năng trong thời hạn',
      'Đổi máy làm việc linh hoạt'
    ],
    isPopular: false,
  };
};

// Public Services
export const publicApi = {
  getPlans: async () => {
    try {
      const res = await axiosClient.get('/plans');
      if (res.data && res.data.length > 0) {
        return res.data.map(p => {
          const presentation = getPlanPresentation(p);
          return {
            id: p.id,
            durationMonths: p.duration_months,
            name: presentation.name,
            price: typeof p.price === 'number' ? `${p.price.toLocaleString('vi-VN')}đ` : p.price,
            period: presentation.period,
            description: presentation.description,
            features: presentation.features,
            isPopular: presentation.isPopular,
          };
        });
      }
      throw new Error("No plans");
    } catch {
      return [
        {
          id: 'p-trial',
          durationMonths: 0,
          name: 'Dùng thử 14 ngày',
          price: '0đ',
          period: '/ 14 ngày',
          description: 'Dùng trọn bộ BIMAutomation trên công việc thật trước khi quyết định.',
          features: ['Toàn bộ plugin và workflow AI', 'Không cần thẻ thanh toán', 'Tương thích Revit 2022–2027', 'Hỗ trợ cài đặt ban đầu'],
          isPopular: false
        },
        {
          id: 'p-month',
          durationMonths: 1,
          name: 'Gói cá nhân tháng',
          price: '250.000đ',
          period: '/ tháng',
          description: 'Toàn bộ BIMAutomation với lựa chọn thanh toán linh hoạt theo tháng.',
          features: ['Toàn bộ plugin BIMAutomation', 'Kết nối Codex, Claude và Cursor', 'Cập nhật tính năng trong thời hạn', 'Đổi máy làm việc linh hoạt'],
          isPopular: false
        },
        {
          id: 'p-halfyear',
          durationMonths: 6,
          name: 'Gói cá nhân 6 tháng',
          price: '1.500.000đ',
          period: '/ 6 tháng',
          description: 'Thời hạn hoàn hảo cho một giai đoạn dự án BIM với chi phí tiết kiệm.',
          features: ['Toàn bộ plugin BIMAutomation', 'Kết nối Codex, Claude và Cursor', 'Ưu tiên giải đáp kỹ thuật', 'Đổi máy làm việc linh hoạt'],
          isPopular: false
        },
        {
          id: 'p-year',
          durationMonths: 12,
          name: 'Gói cá nhân năm',
          price: '2.500.000đ',
          period: '/ năm',
          description: 'Trọn bộ BIMAutomation cả năm với chi phí tốt hơn cho người dùng thường xuyên.',
          features: ['Mọi quyền lợi của gói tháng', 'Tiết kiệm tương đương 2 tháng', 'Ưu tiên hỗ trợ qua Zalo', 'Nhận các bản cập nhật mới'],
          isPopular: true
        }
      ];
    }
  },

  getPromotionCampaign: async () => {
    try {
      const res = await axiosClient.get('/promotions/current');
      return res.data;
    } catch {
      return { is_active: false, campaign: null, plans: [] };
    }
  },

  getFeatures: async () => {
    try {
      const res = await axiosClient.get('/public/features');
      return res.data;
    } catch {
      return [
        { id: 'rebar-ai', title: 'AI Mô hình hóa Cốt thép 3D', category: 'Kết cấu & Cốt thép', description: 'Tự động bố trí thép Cột, Dầm, Móng, Vách, Sàn theo TCVN 5574:2018.', image: '/assets/product/real/column-rebar-revit-2025.jpg' },
        { id: 'drawing-rebar', title: 'Tự động Triển khai Bản vẽ Lên Sheet', category: 'Triển khai Bản vẽ', description: 'Tạo Sheet dầm liên tục, đài móng, tự động cắt mặt cắt và gắn Rebar Tag.', image: '/assets/product/real/beam-rebar-revit-2025.jpg' },
        { id: 'mcp-hub', title: 'Hệ thống 57 MCP Tools', category: 'AI & Giao thức MCP', description: 'Kết nối trực tiếp Claude Desktop và Cursor IDE vào Revit qua giao thức MCP chuẩn.', image: '/assets/product/real/mcp-server-revit-2025.jpg' },
        { id: 'wall-rebar', title: 'Bố trí thép Vách', category: 'Kết cấu & Cốt thép', description: 'Thiết lập thép dọc, thép ngang, thép giằng và kiểm tra mô hình bằng review 3D.', image: '/assets/product/real/wall-rebar-revit-2025.jpg' }
      ];
    }
  },

  getTutorials: async () => {
    try {
      const res = await axiosClient.get('/public/tutorials');
      return res.data;
    } catch {
      return [
        { id: 'revit-mcp-beam-rebar', title: 'Revit MCP – Hướng dẫn vẽ thép dầm', level: 'Thực hành', videoUrl: 'https://www.youtube.com/embed/VmM6KdZ624Q' },
        { id: 'revit-mcp-installation', title: 'Revit MCP – Hướng dẫn cài đặt BIMAutomation', level: 'Cơ bản', videoUrl: 'https://www.youtube.com/embed/DMfI2InIZAs' }
      ];
    }
  },

  getReleases: async () => {
    try {
      const res = await axiosClient.get('/public/release/latest');
      if (res.data) {
        const d = res.data;
        const changelogLines = d.release_notes
          ? d.release_notes.split('\n').filter(Boolean)
          : [
              'Tích hợp 57 MCP Tools và hệ thống AI Rebar Engine thế hệ mới',
              'Hỗ trợ chính thức Autodesk Revit 2022, 2023, 2024, 2025, 2026, 2027',
              'Cơ chế kích hoạt 1-click qua Google OAuth PKCE Server-Authoritative',
              'Bổ sung bộ 18 lệnh Ribbon trên tab BIMAutomation'
            ];

        return {
          latestVersion: d.version || 'v2.5.0',
          releaseDate: d.released_at ? new Date(d.released_at).toLocaleDateString('vi-VN') : 'Mới nhất',
          fileSize: d.file_size_label || '48.5 MB',
          sha256Hash: d.sha256_hash || null,
          revitVersions: `Revit ${d.minimum_revit_version || 2022} - ${d.maximum_revit_version || 2027}`,
          downloadUrl: d.download_url || '#download-link',
          changelog: changelogLines
        };
      }
      throw new Error("No release");
    } catch {
      return {
        latestVersion: 'v2.5.0',
        releaseDate: '2026-08-20',
        fileSize: '48.5 MB',
        sha256Hash: null,
        revitVersions: 'Revit 2022, 2023, 2024, 2025, 2026, 2027',
        downloadUrl: '#download-link',
        changelog: [
          'Tích hợp 57 MCP Tools và hệ sinh thái AI Rebar Engine',
          'Bổ sung 18 lệnh Ribbon chuyên dụng trên tab BIMAutomation',
          'Hỗ trợ chính thức Autodesk Revit 2022–2027 (64-bit)',
          'Tự động triển khai bản vẽ dầm và đài móng liên tục lên Sheet'
        ]
      };
    }
  },

  sendFeedback: async (payload) => {
    const categoryToType = {
      'Gợi ý tính năng mới': 'FEATURE',
      'Báo lỗi Add-in (Bug Report)': 'BUG',
      'Hỗ trợ License / Thanh toán': 'OTHER',
      'Góp ý khác': 'OTHER'
    };
    return await axiosClient.post('/feedback', {
      name: payload.name,
      email: payload.email,
      type: categoryToType[payload.category] || 'OTHER',
      title: payload.category,
      content: payload.content
    });
  }
};

// Customer Account Services
export const customerApi = {
  getLicenses: async () => {
    try {
      const res = await axiosClient.get('/account/licenses');
      if (Array.isArray(res.data)) {
        return res.data.map(lic => ({
          id: lic.id,
          key: lic.license_key,
          planName: formatPlanName(lic.plan?.name || lic.plan_name),
          status: lic.status || 'ACTIVE',
          activatedAt: lic.activated_at
            ? new Date(lic.activated_at).toLocaleDateString('vi-VN')
            : (lic.starts_at ? new Date(lic.starts_at).toLocaleDateString('vi-VN') : (lic.created_at ? new Date(lic.created_at).toLocaleDateString('vi-VN') : 'Hôm nay')),
          expiresAt: lic.expires_at
            ? new Date(lic.expires_at).toLocaleDateString('vi-VN')
            : '30 ngày',
          hardwareId: lic.device_id || 'Chưa liên kết máy',
          activeDevices: lic.device_id ? 1 : 0,
          maxDevices: 1
        }));
      }
      return [];
    } catch (err) {
      console.error('Error fetching customer licenses:', err);
      return [];
    }
  },

  getOrders: async () => {
    try {
      const res = await axiosClient.get('/account/orders');
      if (Array.isArray(res.data)) {
        return res.data.map(ord => ({
          id: ord.order_code || (typeof ord.id === 'string' ? ord.id.substring(0, 8).toUpperCase() : ord.id),
          date: ord.created_at ? new Date(ord.created_at).toLocaleDateString('vi-VN') : 'Mới đây',
          planName: formatPlanName(ord.plan?.name || ord.plan_name),
          amount: typeof ord.amount === 'number' ? `${ord.amount.toLocaleString('vi-VN')}đ` : (ord.amount || '0đ'),
          paymentMethod: ord.status === 'PAID' ? 'Chuyển khoản QR (VietQR)' : 'Chờ thanh toán',
          status: ord.status || 'PENDING',
          invoiceUrl: '#'
        }));
      }
      return [];
    } catch (err) {
      console.error('Error fetching customer orders:', err);
      return [];
    }
  },

  createOrder: async (planId) => {
    return await axiosClient.post('/orders', { plan_id: planId });
  },
  getOrder: async (orderId) => (await axiosClient.get(`/orders/${orderId}`)).data,
  getOrderQr: async (orderId) => (await axiosClient.get(`/orders/${orderId}/qr`)).data,
};

export const authApi = {
  forgotPassword: async (email) => axiosClient.post('/auth/reset-password/forgot-password', { email }),
  resetPassword: async (token, password) => axiosClient.post('/auth/reset-password/reset-password', { token, password }),
};

// Admin Services
export const adminApi = {
  getStats: async () => {
    const res = await axiosClient.get('/admin/dashboard/stats');
    const d = res.data || {};
    return {
      totalRevenue: typeof d.total_revenue === 'number' ? `${d.total_revenue.toLocaleString('vi-VN')}đ` : '0đ',
      totalCustomers: d.total_users || 0,
      activeLicenses: d.active_licenses || 0,
      pendingOrders: d.pending_orders || 0,
      recentGrowth: typeof d.revenue_growth_pct === 'number' ? `${d.revenue_growth_pct > 0 ? '+' : ''}${d.revenue_growth_pct}%` : '—'
    };
  },

  getCustomers: async () => {
    const res = await axiosClient.get('/admin/customers');
    if (!Array.isArray(res.data)) return [];
    return res.data.map(c => ({
      id: c.id,
      fullName: c.name || 'Chưa cập nhật',
      email: c.email,
      phone: c.phone || '—',
      jobTitle: c.job_title || '—',
      revitVersion: c.revit_version || '—',
      useCase: c.use_case || '—',
      isTrialRegistered: !!c.is_trial_registered,
      role: c.role || 'USER',
      activePlan: c.active_plan ? formatPlanName(c.active_plan) : null,
      licenseStatus: c.license_status || null,
      totalSpent: typeof c.total_spent === 'number' ? `${c.total_spent.toLocaleString('vi-VN')}đ` : '0đ',
      status: c.is_active ? 'Active' : 'Inactive',
      joinedAt: c.joined_at ? formatAdminDateTime(c.joined_at) : '—'
    }));
  },

  grantAdminRole: async (userId) =>
    (await axiosClient.post(`/admin/customers/${userId}/grant-admin`)).data,

  getLicenses: async () => {
    const res = await axiosClient.get('/admin/licenses');
    if (!Array.isArray(res.data)) return [];
    return res.data.map(lic => {
      const expires = lic.expires_at ? new Date(lic.expires_at) : null;
      const now = new Date();
      const remainingDays = expires ? Math.max(0, Math.ceil((expires - now) / (1000 * 60 * 60 * 24))) : 30;
      return {
        id: lic.id,
        key: lic.license_key,
        customer: lic.user?.name || 'Chưa cập nhật',
        email: lic.user?.email || '—',
        plan: formatPlanName(lic.plan_name || lic.plan?.name),
        startsAt: lic.starts_at ? new Date(lic.starts_at).toLocaleDateString('vi-VN') : (lic.created_at ? new Date(lic.created_at).toLocaleDateString('vi-VN') : 'Hôm nay'),
        expiresAt: expires ? expires.toLocaleDateString('vi-VN') : '30 ngày',
        remainingDays,
        status: lic.status,
        isOnline: !!lic.is_currently_online,
        lastSeenAt: lic.last_seen_at ? new Date(lic.last_seen_at).toLocaleString('vi-VN') : 'Chưa có tín hiệu',
        device: lic.device_id || (lic.user?.active_device_name || 'Chưa liên kết máy'),
        revitVersion: lic.user?.revit_version || '2025',
        platform: 'Windows',
      };
    });
  },

  getDeviceTrials: async () => {
    const res = await axiosClient.get('/admin/device-trials');
    if (!Array.isArray(res.data)) return [];
    return res.data.map(t => {
      const expires = new Date(t.trial_expires_at);
      const now = new Date();
      const remainingDays = Math.max(0, Math.ceil((expires - now) / (1000 * 60 * 60 * 24)));
      return {
        id: t.id,
        fingerprintHash: t.fingerprint_hash,
        displayName: t.display_name || 'PC-BIM',
        platform: t.platform || 'Windows',
        revitVersion: t.revit_version || 'Revit',
        appVersion: t.app_version || 'v2.4.1',
        firstTrialAt: t.first_trial_at ? new Date(t.first_trial_at).toLocaleDateString('vi-VN') : '—',
        trialExpiresAt: t.trial_expires_at ? new Date(t.trial_expires_at).toLocaleDateString('vi-VN') : '—',
        remainingDays,
        status: t.status,
        resetCount: t.reset_count || 0,
        userEmail: t.last_user_email || t.initial_user_email || '—',
        isCurrentlyActive: t.is_currently_active || false,
        isOnline: !!t.is_currently_online,
        lastSeenAt: t.last_seen_at ? new Date(t.last_seen_at).toLocaleString('vi-VN') : 'Chưa có tín hiệu',
      };
    });
  },

  resetDeviceTrial: async (trialId, days = 14) =>
    (await axiosClient.post(`/admin/device-trials/${trialId}/reset?days=${days}`)).data,

  grantDeviceTrial: async (trialId, days = 14) =>
    (await axiosClient.post(`/admin/device-trials/${trialId}/grant?days=${days}`)).data,

  revokeDeviceTrial: async (trialId) =>
    (await axiosClient.post(`/admin/device-trials/${trialId}/revoke`)).data,

  blockDeviceTrial: async (trialId) =>
    (await axiosClient.post(`/admin/device-trials/${trialId}/block`)).data,

  setActiveDeviceTrial: async (trialId) =>
    (await axiosClient.post(`/admin/device-trials/${trialId}/set-active`)).data,

  deleteDeviceTrial: async (trialId) =>
    (await axiosClient.delete(`/admin/device-trials/${trialId}`)).data,


  resetLicenseDevice: async (licenseId) =>
    (await axiosClient.post(`/admin/licenses/${licenseId}/reset-device`)).data,

  updateLicenseStatus: async (licenseId, status) =>
    (await axiosClient.post(`/admin/licenses/${licenseId}/status`, { status })).data,

  getOrders: async () => {
    const res = await axiosClient.get('/admin/orders');
    if (!Array.isArray(res.data)) return [];
    return res.data.map(ord => ({
      id: ord.order_code,
      customer: ord.user?.name || 'Chưa cập nhật',
      email: ord.user?.email || '—',
      plan: ord.plan?.name || 'Gói bản quyền',
      amount: typeof ord.amount === 'number' ? `${ord.amount.toLocaleString('vi-VN')}đ` : '0đ',
      date: ord.created_at ? new Date(ord.created_at).toLocaleDateString('vi-VN') : '—',
      status: ord.status
    }));
  },

  getPayments: async () => {
    const res = await axiosClient.get('/admin/payments');
    if (!Array.isArray(res.data)) return [];
    return res.data.map(p => ({
      id: p.id,
      orderId: p.order_code,
      provider: p.provider,
      txHash: p.transaction_id || '—',
      amount: typeof p.amount === 'number' ? `${p.amount.toLocaleString('vi-VN')}đ` : '0đ',
      time: p.created_at ? new Date(p.created_at).toLocaleString('vi-VN') : '—',
      status: p.status
    }));
  },

  getRevenue: async () => {
    const res = await axiosClient.get('/admin/revenue');
    if (!Array.isArray(res.data)) return [];
    return res.data.map(r => ({
      month: r.period,
      revenue: r.revenue,
      revenueLabel: `${r.revenue.toLocaleString('vi-VN')}đ`,
      orders: r.orders
    }));
  },

  getFeedbacks: async () => {
    const res = await axiosClient.get('/admin/feedbacks');
    if (!Array.isArray(res.data)) return [];
    return res.data.map(f => ({
      id: f.id,
      name: f.name || 'Người dùng ẩn danh',
      email: f.email || '—',
      category: f.type,
      title: f.title,
      content: f.content,
      date: f.created_at ? new Date(f.created_at).toLocaleDateString('vi-VN') : '—'
    }));
  },

  getReleases: async () => {
    const res = await axiosClient.get('/admin/releases');
    if (!Array.isArray(res.data)) return [];
    return res.data.map(r => ({
      id: r.id,
      version: r.version,
      downloadUrl: r.download_url,
      releaseNotes: r.release_notes,
      fileSizeLabel: r.file_size_label,
      sha256Hash: r.sha256_hash,
      minimumRevitVersion: r.minimum_revit_version,
      maximumRevitVersion: r.maximum_revit_version,
      packages: r.packages || [],
      isActive: r.is_active,
      releasedAt: r.released_at ? new Date(r.released_at).toLocaleDateString('vi-VN') : '—'
    }));
  },

  createRelease: async (payload) =>
    (await axiosClient.post('/admin/releases', payload)).data,

  getPromotion: async () => {
    const res = await axiosClient.get('/admin/promotions');
    return res.data;
  },

  updatePromotion: async (payload) => {
    const res = await axiosClient.put('/admin/promotions', payload);
    return res.data;
  }
};
