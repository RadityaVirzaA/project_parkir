// Simpan label dan alamat halaman kerja untuk setiap peran akun. #peran
export const roles = {
  petugas_masuk: { label: 'Petugas Masuk', home: '/petugas-masuk' },
  petugas_keluar: { label: 'Petugas Keluar', home: '/petugas-keluar' },
  admin: { label: 'Admin', home: '/admin/akun' },
  owner: { label: 'Owner', home: '/owner/pendapatan' }
};

export function roleHomePath(role) {
  // Gunakan halaman login sebagai tujuan cadangan untuk peran yang tidak dikenal. #pengalihan
  return Object.hasOwn(roles, role) ? roles[role].home : '/masuk';
}
