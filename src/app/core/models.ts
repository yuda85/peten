export type Role = 'admin' | 'commander' | 'soldier';
export type ProfileStatus = 'pending' | 'approved' | 'blocked';

export interface Profile {
  id: string;
  email: string | null;
  full_name: string;
  personal_number: string;
  role: Role;
  status: ProfileStatus;
  created_at: string;
}

export interface Invite {
  token: string;
  role: Role;
  note: string;
  created_at: string;
  expires_at: string;
  used_by: string | null;
  used_at: string | null;
}

export interface Soldier {
  id: string;
  full_name: string;
  personal_number: string;
  phone: string;
  position: string;
  notes: string;
  active: boolean;
}

export interface VehicleTemplate {
  id: string;
  name: string;
  plate: string;
  slots: string[];
  sort: number;
}

export interface ShabtzakSlot {
  role: string;
  soldierId: string | null;
}

export interface ShabtzakVehicle {
  id: string;
  name: string;
  plate: string;
  slots: ShabtzakSlot[];
}

export interface ShabtzakData {
  vehicles: ShabtzakVehicle[];
}

export interface Shabtzak {
  id: string;
  title: string;
  date: string;
  notes: string;
  data: ShabtzakData;
  created_at: string;
  updated_at: string;
}

export interface EquipmentItem {
  id: string;
  name: string;
  category: string;
  is_basic: boolean;
  required_qty: number;
  sort: number;
}

export interface Signing {
  id: string;
  soldier_id: string;
  item_id: string;
  quantity: number;
  serial: string;
  notes: string;
  signed_at: string;
}

/** ציוד מחלקתי – signed by a commander, belongs to the whole platoon. */
export interface PlatoonGear {
  id: string;
  name: string;
  category: string;
  quantity: number;
  serial: string;
  signer_id: string | null;
  notes: string;
  signed_at: string;
  sort: number;
}

export type PlatoonStatus = 'ok' | 'missing' | 'faulty';

export interface PlatoonItem {
  id: string;
  name: string;
  category: string;
  serial: string;
  quantity: number;
  status: PlatoonStatus;
  holder: string;
  notes: string;
  checked_at: string | null;
  updated_at: string;
  sort: number;
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'אדמין',
  commander: 'מפקד',
  soldier: 'חייל',
};

export const STATUS_LABEL: Record<ProfileStatus, string> = {
  pending: 'ממתין',
  approved: 'מאושר',
  blocked: 'חסום',
};

export const PLATOON_STATUS_LABEL: Record<PlatoonStatus, string> = {
  ok: 'תקין',
  missing: 'חסר',
  faulty: 'תקול',
};
