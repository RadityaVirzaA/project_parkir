CREATE DATABASE IF NOT EXISTS parkir CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE parkir;
-- #skema-db Username unik. Akun menyimpan hash kata sandi dan satu dari empat peran.
CREATE TABLE users (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 username VARCHAR(50) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL,
 role ENUM('petugas_masuk','petugas_keluar','admin','owner') NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;
-- Sesi merujuk akun dan otomatis ikut terhapus jika akun berhasil dihapus.
CREATE TABLE sessions (
 token_hash CHAR(64) PRIMARY KEY,
 user_id INT UNSIGNED NOT NULL,
 expires_at DATETIME(3) NOT NULL,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
-- Jenis kendaraan adalah kunci tarif dan dirujuk oleh area, kendaraan, serta transaksi.
CREATE TABLE rates (
 vehicle_type VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin PRIMARY KEY,
 hourly_rate INT UNSIGNED NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 CHECK (hourly_rate > 0)
) ENGINE=InnoDB;
CREATE TABLE parking_areas (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(100) NOT NULL UNIQUE,
 ticket_prefix VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin UNIQUE,
 vehicle_type VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin,
 capacity INT UNSIGNED NOT NULL,
 occupied INT UNSIGNED NOT NULL DEFAULT 0,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 CONSTRAINT fk_parking_areas_vehicle_type FOREIGN KEY (vehicle_type) REFERENCES rates(vehicle_type),
 -- Keterisian tidak boleh melebihi kapasitas dan kapasitas harus positif.
 CHECK (capacity > 0 AND occupied <= capacity)
) ENGINE=InnoDB;
-- Log menyimpan pelaku, objek, rincian JSON, dan waktu pencatatan.
CREATE TABLE activity_logs (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 user_id INT UNSIGNED NOT NULL,
 action VARCHAR(80) NOT NULL,
 entity_id VARCHAR(64) NOT NULL,
 detail JSON NOT NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 FOREIGN KEY (user_id) REFERENCES users(id),
 INDEX (created_at)
) ENGINE=InnoDB;

CREATE TABLE vehicles (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 plate VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 vehicle_type VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 FOREIGN KEY (vehicle_type) REFERENCES rates(vehicle_type)
) ENGINE=InnoDB;
-- Satu baris menyimpan satu kunjungan, dari waktu masuk sampai pembayaran.
CREATE TABLE parking_transactions (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 ticket CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 ticket_code VARCHAR(11) CHARACTER SET ascii COLLATE ascii_bin,
 vehicle_id INT UNSIGNED NOT NULL,
 plate VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 vehicle_type VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 area_id INT UNSIGNED NOT NULL,
 area_name VARCHAR(100) NOT NULL,
 entry_by INT UNSIGNED NOT NULL,
 entry_at DATETIME(3) NOT NULL,
 hourly_rate INT UNSIGNED NOT NULL,
 status ENUM('MASUK','KELUAR') NOT NULL DEFAULT 'MASUK',
 -- #unik-aktif Kunci turunan hanya berisi nilai selama MASUK, sehingga kode bisa dipakai lagi setelah KELUAR.
 active_vehicle_id INT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status='MASUK' THEN vehicle_id ELSE NULL END) STORED,
 active_ticket_code VARCHAR(11) CHARACTER SET ascii COLLATE ascii_bin GENERATED ALWAYS AS (CASE WHEN status='MASUK' THEN ticket_code ELSE NULL END) STORED,
 quote_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin,
 quoted_at DATETIME(3),
 exit_by INT UNSIGNED,
 exit_at DATETIME(3),
 duration_seconds BIGINT UNSIGNED,
 billed_hours INT UNSIGNED,
 fee BIGINT UNSIGNED,
 cash_received BIGINT UNSIGNED,
 change_due BIGINT UNSIGNED,
 UNIQUE KEY one_active_vehicle (active_vehicle_id),
 UNIQUE KEY one_active_ticket_code (active_ticket_code),
 -- Indeks membantu pembacaan kode aktif, riwayat, dan rekap waktu keluar.
 INDEX area_active_codes (area_id,status,ticket_code),
 INDEX ticket_code_history (ticket_code,entry_at,id),
 INDEX plate_history (plate,status,id),
 INDEX report_exits (status,exit_at,id),
 -- Foreign key menjaga rujukan riwayat ke kendaraan, tarif, area, dan petugas.
 FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
 FOREIGN KEY (vehicle_type) REFERENCES rates(vehicle_type),
 FOREIGN KEY (area_id) REFERENCES parking_areas(id),
 FOREIGN KEY (entry_by) REFERENCES users(id),
 FOREIGN KEY (exit_by) REFERENCES users(id),
 -- #integritas-pembayaran Estimasi harus kosong semua atau lengkap. Pelunasan harus konsisten dengan status.
 CHECK ((quote_id IS NULL AND quoted_at IS NULL AND duration_seconds IS NULL AND billed_hours IS NULL AND fee IS NULL)
     OR (quote_id IS NOT NULL AND quoted_at IS NOT NULL AND duration_seconds IS NOT NULL
         AND billed_hours IS NOT NULL AND billed_hours >= 1 AND fee IS NOT NULL)),
 CHECK ((status='MASUK' AND exit_by IS NULL AND exit_at IS NULL AND cash_received IS NULL AND change_due IS NULL)
     OR (status='KELUAR' AND exit_by IS NOT NULL AND exit_at IS NOT NULL AND quote_id IS NOT NULL
         AND cash_received IS NOT NULL AND change_due IS NOT NULL
         AND cash_received >= fee AND cash_received = fee + change_due))
) ENGINE=InnoDB;
-- #request-ulang Kunci gabungan mengikat hasil satu permintaan pada akun, jenis operasi, dan kunci retry.
CREATE TABLE parking_requests (
 user_id INT UNSIGNED NOT NULL,
 operation ENUM('entry','exit') NOT NULL,
 request_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 payload_hash CHAR(64) NOT NULL,
 result JSON,
 PRIMARY KEY (user_id,operation,request_key),
 FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;
