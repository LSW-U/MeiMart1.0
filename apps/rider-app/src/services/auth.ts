import type { RiderProfile } from '@/src/types/rider';

import { api, isMockMode } from './api';

export type LoginPayload = {
  phone: string;
  password?: string;
  code?: string;
};

export type AuthResult = {
  userId: string;
  role: 'customer' | 'rider' | 'super_admin' | 'warehouse_staff' | 'customer_service';
  phone: string | null;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  accessToken: string;
  refreshToken: string;
  // login 后立即用 getProfile() 拿骑手信息；mock 模式直接构造
  rider?: RiderProfile;
};

const phoneRegex = /^(\+670)?[2-9]\d{6,7}$/;

export function isValidPhone(phone: string): boolean {
  return phoneRegex.test(phone.replace(/[\s-]/g, ''));
}

// mock 模式下返回 fake 数据，让 dev 环境 UI 全流程可演示
const mockRider: RiderProfile = {
  id: 'r001',
  userId: 'mock-uid',
  riderName: 'Alex Rider',
  phone: '+670 7700 0000',
  vehicleType: 'MOTORCYCLE',
  vehiclePlate: 'BI-1234567',
  status: 'OFFLINE',
  applicationStatus: 'APPROVED',
  totalDeliveries: 0,
  rating: 5,
  isOnline: false,
  preferredWarehouseIds: [],
  createdAt: new Date(0).toISOString(),
  updatedAt: new Date(0).toISOString(),
};

function mockDelay<T>(value: T, ms = 400): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

// Why: 后端 login-password / login-sms 响应结构（模拟器代验发现收口 20261125）：
// 顶层即业务字段（无 user 嵌套对象）——auth.controller.ts mobile 分支返回扁平
// {userId, role, accessToken, refreshToken, accessExpiresAt, refreshExpiresAt}。
// 旧实现取 res.data.user.id 必崩 TypeError。对齐 client-app auth.ts 顶层拍平口径。
// 注意：mock-login 响应结构与本族不同（user 嵌套），在 mockLogin 内部单独解析。
type BackendLoginResponse = {
  userId: string;
  role: AuthResult['role'];
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: number;
  refreshExpiresAt: number;
};

// Why: mock-login 响应结构，与普通 login 不同（含 accessExpiresAt/refreshExpiresAt）
// api.ts 响应拦截器会剥掉 { success: true, data: T } 层
// Why: 后端 mock-login 支持 userId 优先（mock-login.controller.ts），缺省恒解析
// seed admin（+67099999999）——快速登录按钮显式传 Test Rider userId 防语义错位
// （请求体形状：{role, deviceType, userId?}，在 mockLogin 内联构造）。

// Test Rider userId（seed 稳定值，DB 实证 20261125；user + rider_profile 均在）
export const DEV_RIDER_USER_ID = '27e3659e-ecea-4274-8291-c6f7b7f3e27f';

// Why: mock-login 响应结构与普通 login 不同（user 嵌套对象），在 mockLogin 内部拍平
type MockLoginRawResponse = {
  user: {
    id: string;
    role: AuthResult['role'];
    deviceType: string;
    phone: string | null;
    email: string | null;
    name: string | null;
  };
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: number;
  refreshExpiresAt: number;
};

export const authApi = {
  async sendSmsCode(phone: string): Promise<{ success: boolean; expireIn: number }> {
    if (!isValidPhone(phone)) {
      throw new Error('invalid_phone');
    }
    if (isMockMode) {
      return mockDelay({ success: true, expireIn: 300 }, 300);
    }
    const res = await api.post<{ expireIn: number }>('/common/auth/sms-code', {
      phone,
      scene: 'LOGIN',
    });
    return { success: true, expireIn: res.data.expireIn };
  },

  async login(payload: LoginPayload): Promise<AuthResult> {
    if (isMockMode) {
      return mockDelay(
        {
          userId: mockRider.userId,
          role: 'rider',
          phone: mockRider.phone,
          email: null,
          name: mockRider.riderName,
          avatarUrl: null,
          accessToken: 'mock-token-' + Date.now(),
          refreshToken: 'mock-refresh-' + Date.now(),
          rider: { ...mockRider },
        },
        500,
      );
    }
    if (payload.password) {
      const res = await api.post<BackendLoginResponse>('/common/auth/login-password', {
        phone: payload.phone,
        password: payload.password,
      });
      return {
        userId: res.data.userId,
        role: res.data.role.toLowerCase() as AuthResult['role'],
        phone: payload.phone,
        email: null,
        name: null,
        avatarUrl: null,
        accessToken: res.data.accessToken,
        refreshToken: res.data.refreshToken,
      };
    }
    if (payload.code) {
      const res = await api.post<BackendLoginResponse>('/common/auth/login-sms', {
        phone: payload.phone,
        smsCode: payload.code,
      });
      return {
        userId: res.data.userId,
        role: res.data.role.toLowerCase() as AuthResult['role'],
        phone: payload.phone,
        email: null,
        name: null,
        avatarUrl: null,
        accessToken: res.data.accessToken,
        refreshToken: res.data.refreshToken,
      };
    }
    throw new Error('login requires password or code');
  },

  // Why: mock-login 仅 dev/staging 可用，跳过密码验证，直接按 role/deviceType 登录
  // 用于骑手端开发调试，避免需要真实骑手账号密码
  // role: customer → 用于注册骑手申请（apply 要求 customer 角色）
  // role: rider → 用于骑手功能测试
  async mockLogin(role: 'customer' | 'rider' = 'rider', userId?: string): Promise<AuthResult> {
    if (isMockMode) {
      return mockDelay(
        {
          userId: userId ?? mockRider.userId,
          role,
          phone: mockRider.phone,
          email: null,
          name: mockRider.riderName,
          avatarUrl: null,
          accessToken: 'mock-token-' + Date.now(),
          refreshToken: 'mock-refresh-' + Date.now(),
          rider: role === 'rider' ? { ...mockRider } : undefined,
        },
        500,
      );
    }
    const deviceType = role === 'rider' ? 'rider_app' : 'client_app';
    // Why: 后端 mock-login 要求 role 大写（RIDER/CUSTOMER），前端内部用小写
    const res = await api.post<MockLoginRawResponse>('/common/auth/mock-login', {
      role: role.toUpperCase(),
      deviceType,
      ...(userId ? { userId } : {}),
    });
    return {
      userId: res.data.user.id,
      role: res.data.user.role.toLowerCase() as AuthResult['role'],
      phone: res.data.user.phone,
      email: res.data.user.email,
      name: res.data.user.name,
      avatarUrl: null,
      accessToken: res.data.accessToken,
      refreshToken: res.data.refreshToken,
    };
  },

  async logout(refreshToken: string): Promise<{ success: boolean }> {
    if (isMockMode) {
      return mockDelay({ success: true }, 200);
    }
    // 后端 logout 返回 204 无 body
    await api.post('/common/auth/logout', { refreshToken });
    return { success: true };
  },
};

// 第四轮批4：顶层 sendSmsCode 包装已删（零调用方）。注意与 src/hooks/useAuth.ts:100
// 的同名 hook sendSmsCode 区分——页面统一走 useAuth()（内部 mutation 调 authApi.sendSmsCode），
// 本文件只保留 authApi 本体。
