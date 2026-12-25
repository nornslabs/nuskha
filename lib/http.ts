// TODO: Fetch JSON with two retries and 2s / 6s backoff.
export async function fetchJson<T>(_input: RequestInfo | URL, _init?: RequestInit): Promise<T> {
  throw new Error('TODO: implement fetchJson retries');
}
