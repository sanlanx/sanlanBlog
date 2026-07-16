import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export function GET() {
  return NextResponse.json({ status: 'ok' });
}

export async function POST(req: Request) {
  try {
    const payload = await req.json();
    const code = typeof payload.code === 'string' ? payload.code : '';
    const clientId = typeof payload.client_id === 'string' ? payload.client_id : '';
    const clientSecret = typeof payload.client_secret === 'string' ? payload.client_secret : '';

    if (!code || !clientId || !clientSecret) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'OAuth 参数不完整' },
        { status: 400 }
      );
    }

    const githubRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
      }),
      cache: 'no-store',
    });

    const data = await githubRes.json();
    return NextResponse.json(data, { status: githubRes.ok ? 200 : 502 });
  } catch (error) {
    console.error('GitHub OAuth 代理请求失败:', error);
    return NextResponse.json(
      { error: 'proxy_error', error_description: 'GitHub OAuth 代理暂时不可用' },
      { status: 502 }
    );
  }
}
