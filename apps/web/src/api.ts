export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Envia o arquivo como corpo da requisição. */
export async function upload<T>(path: string, file: File): Promise<T> {
  const res = await fetch(`/api${path}`, { method: 'POST', headers: { 'content-type': file.type || 'image/png' }, body: file });
  const data = await res.json().catch(() => undefined);
  if (!res.ok) throw new ApiError(res.status, data?.message ?? `Erro ${res.status}`);
  return data as T;
}

export async function api<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor. Se ele estava parado, tente de novo em um minuto.');
  }
  const text = await res.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  if (!res.ok) throw new ApiError(res.status, data?.message ?? `Erro ${res.status}`);
  return data as T;
}
