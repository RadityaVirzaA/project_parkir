const defaultBaseUrl = import.meta.env?.VITE_API_BASE_URL || '/api';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', cause } = {}) {
    super(message, { cause });
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function isUncertain(error) {
  return error?.name === 'TimeoutError' || (error instanceof ApiError &&
    (error.status === 0 || error.status >= 500 || error.code === 'INVALID_RESPONSE'));
}

export async function request(path, {
  method = 'GET',
  body,
  token,
  idempotencyKey,
  signal,
  baseUrl = defaultBaseUrl,
  fetcher = globalThis.fetch
} = {}) {
  // Atur header JSON, token, dan kunci permintaan sesuai opsi pemanggil. #api #json
  const headers = new Headers({ Accept: 'application/json' });
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);

  const url = baseUrl.replace(/\/$/, '') + path;
  const init = {
    method,
    headers,
    // Ubah body menjadi teks JSON jika ada data yang dikirim. #json #payload
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store'
  };

  let response;
  try {
    // Tunggu hasil permintaan HTTP dan tangani kegagalan koneksi. #api #error
    response = await fetcher(url, init);
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ApiError('Koneksi ke layanan parkir gagal.', { cause });
  }
  // Kembalikan null untuk respons yang tidak memiliki isi. #respons
  if (response.status === 204) return null;

  // Baca JSON dari server dan bentuk galat dari status serta pesannya. #json #respons #error
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(payload?.error?.message ?? 'Permintaan ke layanan parkir gagal.', {
      status: response.status,
      code: payload?.error?.code ?? 'HTTP_ERROR'
    });
  }
  // Pastikan respons sukses memuat properti data sebelum dikembalikan. #respons #validasi
  if (!payload || typeof payload !== 'object' || !Object.hasOwn(payload, 'data')) {
    throw new ApiError('Format respons layanan parkir tidak dapat dibaca.', {
      status: response.status,
      code: 'INVALID_RESPONSE'
    });
  }

  return payload;
}
