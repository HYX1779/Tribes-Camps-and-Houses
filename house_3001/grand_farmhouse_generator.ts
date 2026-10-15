export type SlotName = 'TL' | 'TC' | 'TR' | 'ML' | 'C' | 'MR' | 'BL' | 'BC' | 'BR';
export type QuadrantName = 'NW' | 'NE' | 'SW' | 'SE';

export interface LayoutValidationResult {
  valid: boolean;
  roomCount: number;
  yardCount: number;
  room2Count: number;
  room3Count: number;
  topology: string;
  roomSlots: SlotName[];
  yardSlots: SlotName[];
  room2Slots: SlotName[];
  room3Slots: SlotName[];
  mergedQuadrant: { id: QuadrantName; nameZh: string; slots: SlotName[]; center: [number, number, number] } | null;
  desc?: string;
  reason?: string;
}

export interface DoorPlan {
  slot: SlotName;
  wall: string;
  face: string;
  type: 'outward' | 'yard';
  target: string | null;
  desc: string;
}

export interface House3001Layout {
  valid: boolean;
  reason?: string;
  slots: Record<SlotName, string>;
  roomSlots: SlotName[];
  yardSlots: SlotName[];
  room2Slots: SlotName[];
  room3Slots: SlotName[];
  roomCount: number;
  yardCount: number;
  room2Count: number;
  room3Count: number;
  topology: string;
  mergedQuadrant: { id: QuadrantName; nameZh: string; slots: SlotName[]; center: [number, number, number] } | null;
  doors: DoorPlan[];
  mainDoor: { slot: SlotName; wall: string; face: string; rotY: number; isOutward: boolean } | null;
  mergedPairs: Array<{ a: SlotName; b: SlotName; wall: string; face: string }>;
  orientationRules: string[];
  topologyRules: string[];
}

export interface House3001Compound {
  category: 'house_3001';
  gridSize: '24x24 (3x3 由9个8x8单元构成)';
  slots: Record<SlotName, string>;
  doorId: string;
  yard2Id: string | null;
  validation: LayoutValidationResult;
  layout: House3001Layout;
}

export declare function validateLayout(slots: Record<SlotName, string>): LayoutValidationResult;
export declare function generateHouse3001Compound(
  slots: Record<SlotName, string>,
  doorId?: string,
  yard2Id?: string | null
): House3001Compound;
export declare function generateRandomHouse3001Compound(options?: {
  roomCount?: number;
  preferYard2?: boolean;
}): House3001Compound;
