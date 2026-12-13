export interface EndpointOption {
  id: string;
  label: string;
  value: string;
  /** If set, clicking this option opens a link instead of using the endpoint */
  externalUrl?: string;
  flag?: string;
  icon?: 'dice';
}

const BASE_ENDPOINTS: EndpointOption[] = [
  {
    id: 'default',
    label: 'По умолчанию',
    value: '162.159.195.1:500',
  },
  {
    id: 'default2',
    label: 'Альтернативный',
    value: 'engage.cloudflareclient.com:2408',
  },
  {
    id: 'fra-1',
    label: 'FRA #1',
    value: '188.114.97.66:4500',
  },
  {
    id: 'fra-2',
    label: 'FRA #2',
    value: '188.114.96.125:4500',
  },
  {
    id: 'fra-random',
    label: 'Франкфурт (случайный)',
    value: '',
    flag: 'DE',
  },
  {
    id: 'custom',
    label: 'Указать свой адрес',
    value: '',
  },
  {
    id: 'random',
    label: 'Случайный',
    value: '',
    icon: 'dice',
  },
  {
    id: 'server-de',
    label: 'Германия',
    value: '',
    externalUrl: 'tg://resolve?domain=findllimonix&post=69',
    flag: 'DE',
  },
  {
    id: 'server-nl',
    label: 'Нидерланды',
    value: '',
    externalUrl: 'tg://resolve?domain=findllimonix&post=69',
    flag: 'NL',
  },
  {
    id: 'server-fi',
    label: 'Финляндия',
    value: '',
    externalUrl: 'tg://resolve?domain=findllimonix&post=69',
    flag: 'FI',
  },
  {
    id: 'server-pl',
    label: 'Польша',
    value: '',
    externalUrl: 'tg://resolve?domain=findllimonix&post=69',
    flag: 'PL',
  },
  {
    id: 'server-lv',
    label: 'Латвия',
    value: '',
    externalUrl: 'tg://resolve?domain=findllimonix&post=69',
    flag: 'LV',
  },
];

const FALLBACK_ENDPOINT = 'engage.cloudflareclient.com:4500';
const EXTRA_ENDPOINT_RE = /^(?:\[[0-9a-f:.]+\]|[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?):(\d{1,5})$/i;

/**
 * Adds your own verified endpoints (for example, per country) to the list.
 * `raw` is a JSON array: [{"id":"nl-1","label":"NL #1","value":"203.0.113.5:2408","flag":"NL"}].
 * Invalid entries are skipped. Extras are placed before "Указать свой адрес".
 */
export function withExtraEndpoints(base: EndpointOption[], raw?: string): EndpointOption[] {
  if (!raw) return base;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!Array.isArray(parsed)) return base;

  const ids = new Set(base.map((e) => e.id));
  const extras: EndpointOption[] = [];
  for (const item of parsed.slice(0, 50)) {
    if (!item || typeof item !== 'object') continue;
    const { id, label, value, flag } = item as Record<string, unknown>;
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,32}$/.test(id) || ids.has(id)) continue;
    if (typeof label !== 'string' || !label.trim() || label.length > 40) continue;
    if (typeof value !== 'string') continue;
    const match = EXTRA_ENDPOINT_RE.exec(value);
    if (!match || Number(match[1]) < 1 || Number(match[1]) > 65535) continue;
    if (flag !== undefined && (typeof flag !== 'string' || !/^[A-Z]{2}$/.test(flag))) continue;
    ids.add(id);
    extras.push({ id, label: label.trim(), value, flag: flag as string | undefined });
  }
  if (extras.length === 0) return base;

  const at = base.findIndex((e) => e.id === 'custom');
  const result = [...base];
  result.splice(at === -1 ? result.length : at, 0, ...extras);
  return result;
}

export const ENDPOINTS: EndpointOption[] = withExtraEndpoints(BASE_ENDPOINTS, process.env.NEXT_PUBLIC_EXTRA_ENDPOINTS);

export function getEndpointValue(id: string, customValue?: string): string {
  if (id === 'custom') return customValue || FALLBACK_ENDPOINT;
  if (id === 'random') return FALLBACK_ENDPOINT;
  if (id === 'fra-random') {
    const pool = ENDPOINTS.filter((e) => e.id.startsWith('fra-') && e.value);
    return pool.length ? pool[Math.floor(Math.random() * pool.length)].value : FALLBACK_ENDPOINT;
  }
  const ep = ENDPOINTS.find((e) => e.id === id);
  return ep?.value || FALLBACK_ENDPOINT;
}

export function isExternalEndpoint(id: string): string | null {
  const ep = ENDPOINTS.find((e) => e.id === id);
  return ep?.externalUrl ?? null;
}
