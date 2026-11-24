/**
 * 模拟器代验发现收口（20261125）：rider-app auth.ts real 分支直测（mock api 层，
 * order.test.ts 同款范式）——
 *   ① loginPassword：后端扁平响应 {userId, role, accessToken, ...}（无 user 嵌套）
 *     顶层拍平解析，不再取 res.data.user.id（旧实现必崩 TypeError）
 *   ② loginSms：同款扁平响应族，同一口径
 *   ③ mockLogin：后端 mock-login 响应 user 嵌套（与 login 族不同），内部拍平 + userId 透传
 * mock 层走 isMockMode=false 强制 real 分支。
 */
import { api } from '../api';
import { authApi, DEV_RIDER_USER_ID } from '../auth';

jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  isMockMode: false,
  api: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

const mockPost = api.post as jest.Mock;

afterEach(() => {
  mockPost.mockReset();
});

describe('authApi.loginPassword 扁平响应解析（模拟器代验发现收口）', () => {
  it('后端扁平响应（无 user 嵌套）：顶层拍平，userId/role/token 全取对', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        userId: 'u-1',
        role: 'RIDER',
        accessToken: 'at-1',
        refreshToken: 'rt-1',
        accessExpiresAt: 1000,
        refreshExpiresAt: 2000,
      },
    });
    const r = await authApi.login({ phone: '+67077777777', password: 'Test Rider123' });
    expect(mockPost).toHaveBeenCalledWith('/common/auth/login-password', {
      phone: '+67077777777',
      password: 'Test Rider123',
    });
    expect(r.userId).toBe('u-1');
    expect(r.role).toBe('rider');
    expect(r.accessToken).toBe('at-1');
    expect(r.refreshToken).toBe('rt-1');
  });

  it('响应缺 user 嵌套也不崩（回归：旧实现取 res.data.user.id 必 TypeError）', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        userId: 'u-2',
        role: 'CUSTOMER',
        accessToken: 'at-2',
        refreshToken: 'rt-2',
        accessExpiresAt: 1000,
        refreshExpiresAt: 2000,
      },
    });
    await expect(authApi.login({ phone: '+6702138744', password: 'x' })).resolves.toMatchObject({
      userId: 'u-2',
      role: 'customer',
    });
  });
});

describe('authApi.loginSms 同款扁平响应族', () => {
  it('顶层拍平 + smsCode 透传', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        userId: 'u-3',
        role: 'RIDER',
        accessToken: 'at-3',
        refreshToken: 'rt-3',
        accessExpiresAt: 1000,
        refreshExpiresAt: 2000,
      },
    });
    const r = await authApi.login({ phone: '+67077777777', code: '123456' });
    expect(mockPost).toHaveBeenCalledWith('/common/auth/login-sms', {
      phone: '+67077777777',
      smsCode: '123456',
    });
    expect(r.userId).toBe('u-3');
    expect(r.role).toBe('rider');
  });
});

describe('authApi.mockLogin user 嵌套族 + userId 透传', () => {
  it('显式 userId：透传 body.userId（快速登录语义错位修复）', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        user: {
          id: 'rider-1',
          role: 'RIDER',
          deviceType: 'rider_app',
          phone: '+67077777777',
          email: null,
          name: 'Test Rider',
        },
        accessToken: 'at-4',
        refreshToken: 'rt-4',
        accessExpiresAt: 1000,
        refreshExpiresAt: 2000,
      },
    });
    const r = await authApi.mockLogin('rider', DEV_RIDER_USER_ID);
    expect(mockPost).toHaveBeenCalledWith('/common/auth/mock-login', {
      role: 'RIDER',
      deviceType: 'rider_app',
      userId: DEV_RIDER_USER_ID,
    });
    expect(r.userId).toBe('rider-1');
    expect(r.role).toBe('rider');
  });

  it('缺省 userId：body 不带 userId 字段（后端兜底 seed admin 语义保持）', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        user: {
          id: 'admin-1',
          role: 'RIDER',
          deviceType: 'rider_app',
          phone: '+67099999999',
          email: null,
          name: 'admin',
        },
        accessToken: 'at-5',
        refreshToken: 'rt-5',
        accessExpiresAt: 1000,
        refreshExpiresAt: 2000,
      },
    });
    await authApi.mockLogin('rider');
    expect(mockPost).toHaveBeenCalledWith('/common/auth/mock-login', {
      role: 'RIDER',
      deviceType: 'rider_app',
    });
  });
});
