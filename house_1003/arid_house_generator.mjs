import {
  validateAridHouseLayout,
  planAridHouseCompound,
  generateRandomAridHouse,
  ALL_ROOM_IDS,
  ALL_YARD_IDS,
  ALL_DOOR_IDS
} from './arid_house_generator.ts';

console.log('=== house_1003 古代干旱区平顶房屋组合生成器 CLI 演示 ===\n');

// 演示 1: 测试非法对角线
console.log('【测试 1: 校验非法对角线房 (TL + BR 是房，TR + BL 是院)】');
const bad = validateAridHouseLayout({
  TL: { isRoom: true },
  TR: { isRoom: false },
  BL: { isRoom: false },
  BR: { isRoom: true },
});
console.log(`合法性: ${bad.valid ? ' 通过' : ' 拦截'}`);
console.log(`原因: ${bad.reason}\n`);

// 演示 2: 测试合法 2 房 2 院北排并联
console.log('【测试 2: 校验 2 房 2 院北排并联 (TL + TR 是房，BL + BR 是院)】');
const good2Room = validateAridHouseLayout({
  TL: { isRoom: true },
  TR: { isRoom: true },
  BL: { isRoom: false },
  BR: { isRoom: false },
});
console.log(`合法性: ${good2Room.valid ? ' 通过' : ' 拦截'}`);
console.log(`拓扑类型: ${good2Room.topology}\n`);

// 演示 3: 随机生成一套方案并输出规划详情
console.log('【测试 3: 随机生成一套古代干旱区平顶民居方案】');
const plan = generateRandomAridHouse();
console.log(`拓扑架构: ${plan.topology}`);
console.log(`房数: ${plan.roomCount} | 院数: ${plan.yardCount}`);
console.log(`天台贯通形态: ${plan.terraceType}`);
console.log(`主通院门配置: 挂接在 [${plan.door.targetSlot}] 单元的 [${plan.door.wall}] 墙面，使用门型 [${plan.door.modelId}]`);
console.log('单元选配明细:');
for (const [slot, unit] of Object.entries(plan.units)) {
  console.log(`  - ${slot}: [${unit.type === 'room' ? '房' : '院'}] ${unit.modelId}`);
}
console.log('\n=== 演示执行完毕 ===');
