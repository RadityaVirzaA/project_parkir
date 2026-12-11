import test from 'node:test';
import assert from 'node:assert/strict';
import { areaCapacity, areasForVehicleType, summarizeCapacity } from '../src/lib/dashboard.js';

test('kapasitas menambahkan area baru dan menghitung slot penuh tanpa membuat area baru', () => {
  const areas = [
    { name: 'Area A', capacity: 25, occupied: 4, available: '21' },
    { name: 'Area B', capacity: 25, occupied: 25, available: 0 },
    { name: 'Area C', capacity: 7, occupied: 2 }
  ];
  assert.deepEqual(areaCapacity(areas[1]), { capacity: 25, occupied: 25, available: 0 });
  assert.deepEqual(summarizeCapacity(areas), { count: 3, capacity: 57, occupied: 31, available: 26 });
  assert.deepEqual(summarizeCapacity([]), { count: 0, capacity: 0, occupied: 0, available: 0 });
});

test('ringkasan tidak menggunakan angka ketika ketersediaan bertentangan atau kapasitas tidak lengkap', () => {
  assert.equal(summarizeCapacity([{ capacity: 25, occupied: 22, available: 5 }]), null);
  assert.equal(summarizeCapacity([{ capacity: 25, occupied: 26 }]), null);
  assert.equal(summarizeCapacity([{ capacity: 25 }]), null);
  assert.equal(areaCapacity(null), null);
  assert.equal(areaCapacity({ capacity: 25, occupied: 25, available: '' }), null);
});

test('pilihan dan kapasitas hanya mencakup jenis yang dipilih, termasuk area yang penuh', () => {
  const motor = { id: 9, name: 'Area A', vehicle_type: 'motor', capacity: 50, occupied: 4 };
  const mobil = { id: 3, name: 'Area B', vehicle_type: 'mobil', capacity: 25, occupied: 25 };
  const legacy = { id: 7, name: 'Area C', vehicle_type: null, capacity: 8, occupied: 0 };
  const areas = [mobil, legacy, motor];
  assert.deepEqual(areasForVehicleType(areas, ''), []);
  assert.deepEqual(areasForVehicleType(areas, 'motor'), [motor]);
  const switched = areasForVehicleType(areas, 'mobil');
  assert.deepEqual(switched, [mobil]);
  assert.equal(switched.some(area => area.id === motor.id), false);
  assert.deepEqual(summarizeCapacity(switched), { count: 1, capacity: 25, occupied: 25, available: 0 });
});
