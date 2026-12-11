function slotCount(value) {
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
}

export function areaCapacity(area) {
  const capacity = slotCount(area?.capacity);
  const occupied = slotCount(area?.occupied);
  const available = slotCount(area?.available);
  if (!Number.isSafeInteger(capacity) || capacity <= 0 ||
      !Number.isSafeInteger(occupied) || occupied < 0 || occupied > capacity ||
      (available !== undefined && available !== capacity - occupied)) return null;
  return { capacity, occupied, available: capacity - occupied };
}

export function summarizeCapacity(areas) {
  const totals = { count: areas.length, capacity: 0, occupied: 0, available: 0 };
  for (const area of areas) {
    const slots = areaCapacity(area);
    if (!slots) return null;
    totals.capacity += slots.capacity;
    totals.occupied += slots.occupied;
    totals.available += slots.available;
  }
  return totals;
}

export function areasForVehicleType(areas, type) {
  return type ? areas.filter(area => area.vehicle_type === type) : [];
}
