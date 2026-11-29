export const roles = {
  petugas_masuk: { label: 'Petugas Masuk', home: '/petugas-masuk' },
  petugas_keluar: { label: 'Petugas Keluar', home: '/petugas-keluar' },
  admin: { label: 'Admin', home: '/admin/akun' },
  owner: { label: 'Owner', home: '/owner/pendapatan' }
};

export function roleHomePath(role) {
  return Object.hasOwn(roles, role) ? roles[role].home : '/masuk';
}
