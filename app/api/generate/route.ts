import { NextResponse } from 'next/server';
import { generateWarpConfig, WarpGenerationError, WarpUpstreamError } from '@/lib/warp-service';
import { checkRateLimit, clientIp } from '@/lib/rate-limit';
import type { GenerateRequest, ApiResponse, GenerateResult } from '@/types';

const MAX_BODY_BYTES = 32 * 1024;
const DEFAULT_RATE_LIMIT_PER_MINUTE = 20;

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': process.env.CORS_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

export async function OPTIONS() {
  return new Response(null, { headers: corsHeaders() });
}

export async function POST(req: Request) {
  // The response contains a private key: never let proxies or browsers cache it.
  const headers = { ...corsHeaders(), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

  const limit = process.env.RATE_LIMIT_PER_MINUTE !== undefined
    ? Number(process.env.RATE_LIMIT_PER_MINUTE)
    : DEFAULT_RATE_LIMIT_PER_MINUTE;
  const rate = checkRateLimit(clientIp(req), limit);
  if (!rate.ok) {
    return json<ApiResponse>(
      { success: false, message: 'Слишком много запросов. Попробуйте позже.' },
      429,
      { ...headers, 'Retry-After': String(rate.retryAfter) },
    );
  }

  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) {
      return json<ApiResponse>({ success: false, message: 'Запрос слишком большой.' }, 413, headers);
    }

    let body: GenerateRequest;
    try {
      body = JSON.parse(raw) as GenerateRequest;
    } catch {
      return json<ApiResponse>({ success: false, message: 'Некорректный JSON.' }, 400, headers);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json<ApiResponse>({ success: false, message: 'Тело запроса должно быть JSON-объектом.' }, 400, headers);
    }

    const result = await generateWarpConfig({
      selectedServices: normalizeServices(body),
      siteMode: body.siteMode || 'all',
      deviceType: body.deviceType || 'awg15',
      endpoint: body.endpoint || 'engage.cloudflareclient.com:4500',
      endpointRandom: body.endpointRandom,
      configFormat: body.configFormat || 'wireguard',
      clashProtocol: body.clashProtocol,
      dnsId: body.dnsId,
      ipv6: body.ipv6,
      excludeLan: body.excludeLan,
      persistentKeepalive: body.persistentKeepalive,
      customI1Domain: body.customI1Domain,
      awg: body.awg,
      mtu: body.mtu,
    });

    return json<ApiResponse<GenerateResult>>({ success: true, content: result }, 200, headers);

  } catch (err) {
    console.error('Generate API error:', err);

    if (err instanceof WarpGenerationError) {
      return json<ApiResponse>({ success: false, message: `Ошибка генерации: ${err.message}` }, 400, headers);
    }
    if (err instanceof WarpUpstreamError) {
      return json<ApiResponse>({ success: false, message: err.message }, 502, headers);
    }
    return json<ApiResponse>({ success: false, message: 'Внутренняя ошибка сервера.' }, 500, headers);
  }
}

function normalizeServices(body: GenerateRequest): string[] {
  if (body.selectedServices !== undefined && !Array.isArray(body.selectedServices)) {
    throw new WarpGenerationError('Неверный список сервисов.');
  }
  if (body.siteMode === 'specific' && (!body.selectedServices || body.selectedServices.length === 0)) {
    return ['all'];
  }
  return body.selectedServices || [];
}

function json<T>(data: T, status: number, headers: Record<string, string>) {
  return NextResponse.json(data, { status, headers });
}
