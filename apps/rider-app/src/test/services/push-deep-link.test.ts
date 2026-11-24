/**
 * 模拟器代验发现收口（20261125）：push-deep-link orderId a 案单测——
 *   ① active task 含该 orderId → 跳 /(main)/tasks（进行中单打 /order/:id 必 404 的修复）
 *   ② 查无 → 落 /order/:id 历史详情
 *   ③ getLists 抛错（弱网）→ 降级落 /order/:id（现状行为，不加新故障模式）
 * routeByPushData 纯路由层直测（mock expo-router + task service，jsdom 环境）。
 * @jest-environment jsdom
 */
import { routeByPushData } from '../../services/push-deep-link';
import { taskApi } from '../../services/task';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));

jest.mock('../../services/task', () => ({
  taskApi: { getLists: jest.fn() },
}));

jest.mock('../../services/api', () => ({
  ...jest.requireActual('../../services/api'),
  isMockMode: false,
}));

const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
const getLists = taskApi.getLists as jest.Mock;

const task = (orderId: string) => ({ id: 't1', orderId, status: 'ASSIGNED' });

afterEach(() => {
  router.push.mockClear();
  getLists.mockReset();
});

describe('orderId 深链任务归属判定（a 案）', () => {
  it('active task（pickups）含 orderId → 跳 /(main)/tasks', async () => {
    getLists.mockResolvedValue({ available: [], pickups: [task('ord-1')], deliveries: [] });
    routeByPushData({ orderId: 'ord-1' });
    await Promise.resolve();
    expect(router.push).toHaveBeenCalledWith('/(main)/tasks');
  });

  it('deliveries 含 orderId → 同样跳 /(main)/tasks', async () => {
    getLists.mockResolvedValue({ available: [], pickups: [], deliveries: [task('ord-2')] });
    routeByPushData({ orderId: 'ord-2' });
    await Promise.resolve();
    expect(router.push).toHaveBeenCalledWith('/(main)/tasks');
  });

  it('查无（历史单）→ 落 /order/:id 历史详情', async () => {
    getLists.mockResolvedValue({ available: [], pickups: [], deliveries: [] });
    routeByPushData({ orderId: 'ord-3' });
    await Promise.resolve();
    expect(router.push).toHaveBeenCalledWith('/order/ord-3');
  });

  it('getLists 抛错（弱网）→ 降级落 /order/:id（不加新故障模式）', async () => {
    getLists.mockRejectedValue(new Error('network down'));
    routeByPushData({ orderId: 'ord-4' });
    await Promise.resolve().then(() => {});
    expect(router.push).toHaveBeenCalledWith('/order/ord-4');
  });

  it('taskId 双键优先：有 taskId 不查归属直接跳 tasks（原语义不动）', () => {
    routeByPushData({ taskId: 't9', orderId: 'ord-5' });
    expect(getLists).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith('/(main)/tasks');
  });
});
