import type { UserAddress } from '@/types/user';

function ensureSingleDefault(list: UserAddress[]): UserAddress[] {
  if (list.length === 0) return [];
  const defaultIdx = list.findIndex((a) => Boolean(a.isDefault));
  const targetIdx = defaultIdx >= 0 ? defaultIdx : 0;
  return list.map((addr, idx) => ({
    ...addr,
    isDefault: idx === targetIdx,
  }));
}

export function normalizeAddresses(raw: unknown): UserAddress[] {
  if (!Array.isArray(raw)) return [];
  const valid: UserAddress[] = [];
  raw.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const recipientName = String(obj.recipientName ?? '').trim();
    const phone = String(obj.phone ?? '').trim();
    const address = String(obj.address ?? '').trim();
    if (!recipientName || !address) return;
    valid.push({
      id: String(obj.id || `addr-${index + 1}`),
      label: typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : undefined,
      recipientName,
      phone,
      address,
      isDefault: Boolean(obj.isDefault),
    });
  });
  return ensureSingleDefault(valid);
}

export function getDefaultAddress(addresses?: UserAddress[] | null): UserAddress | null {
  const list = normalizeAddresses(addresses);
  if (list.length === 0) return null;
  return list.find((a) => a.isDefault) || list[0] || null;
}

export function upsertAddress(
  addresses: UserAddress[],
  incoming: Omit<UserAddress, 'id'> & { id?: string }
): UserAddress[] {
  const current = normalizeAddresses(addresses);
  const id =
    incoming.id && incoming.id.trim()
      ? incoming.id.trim()
      : `addr-${Date.now()}-${current.length + 1}`;

  const nextEntry: UserAddress = {
    id,
    label: incoming.label?.trim() || undefined,
    recipientName: incoming.recipientName.trim(),
    phone: incoming.phone.trim(),
    address: incoming.address.trim(),
    isDefault: Boolean(incoming.isDefault) || current.length === 0,
  };

  const existingIdx = current.findIndex((a) => a.id === id);
  let updated: UserAddress[];
  if (existingIdx >= 0) {
    updated = current.map((item, idx) => (idx === existingIdx ? nextEntry : item));
  } else {
    updated = [...current, nextEntry];
  }

  if (nextEntry.isDefault) {
    return updated.map((item) => ({
      ...item,
      isDefault: item.id === id,
    }));
  }

  return ensureSingleDefault(updated);
}

export function removeAddress(addresses: UserAddress[], id: string): UserAddress[] {
  const current = normalizeAddresses(addresses);
  const filtered = current.filter((a) => a.id !== id);
  return ensureSingleDefault(filtered);
}

export function setDefaultAddress(addresses: UserAddress[], id: string): UserAddress[] {
  const current = normalizeAddresses(addresses);
  const exists = current.some((a) => a.id === id);
  if (!exists) return current;
  return current.map((a) => ({
    ...a,
    isDefault: a.id === id,
  }));
}
