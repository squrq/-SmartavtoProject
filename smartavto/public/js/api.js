export async function api(path, { method = 'GET', body, token } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`/api${path}`, {
      method,
      signal: controller.signal,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) {
      const error = new Error(data?.message || `Ошибка сервера (${res.status})`);
      error.status = res.status;
      error.code = data?.code;
      error.details = data?.errors;
      error.requestId = data?.request_id;
      throw error;
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Сервер не отвечает. Попробуйте позже.');
    if (err instanceof TypeError) throw new Error('Нет соединения с сервером.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
