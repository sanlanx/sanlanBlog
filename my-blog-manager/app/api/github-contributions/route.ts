import type { NextRequest } from 'next/server';
import { ProxyAgent, request as undiciRequest } from 'undici';

type ContributionDay = {
  date: string;
  count: number;
  level: number;
};

type GraphQLContributionDay = {
  contributionCount: number;
  contributionLevel: string;
  date: string;
};

type GraphQLResponse = {
  data?: {
    user?: {
      contributionsCollection: {
        contributionCalendar: {
          totalContributions: number;
          weeks: Array<{ contributionDays: GraphQLContributionDay[] }>;
        };
      };
    } | null;
  };
  errors?: Array<{ message: string }>;
};

const USERNAME_PATTERN = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const GITHUB_HEADERS = {
  Accept: 'text/html',
  'User-Agent': 'sanlan-blog-contributions',
};
const CONTRIBUTION_LEVELS: Record<string, number> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

function getRollingDateRange() {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const fromDate = new Date(`${to}T00:00:00Z`);
  fromDate.setUTCDate(fromDate.getUTCDate() - 364);
  return { from: fromDate.toISOString().slice(0, 10), to, now };
}

async function loadAuthenticatedContributions(username: string, token: string) {
  const { from, to, now } = getRollingDateRange();
  const query = `
    query Contributions($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                contributionCount
                contributionLevel
                date
              }
            }
          }
        }
      }
    }
  `;
  const body = JSON.stringify({
    query,
    variables: {
      login: username,
      from: `${from}T00:00:00Z`,
      to: now.toISOString(),
    },
  });
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'sanlan-blog-contributions',
  };
  const proxyUrl = process.env.HTTPS_PROXY ?? process.env.https_proxy;
  let ok: boolean;
  let responseText: string;

  if (proxyUrl) {
    const dispatcher = new ProxyAgent(proxyUrl);
    try {
      const response = await undiciRequest('https://api.github.com/graphql', {
        method: 'POST',
        dispatcher,
        headers,
        body,
      });
      ok = response.statusCode >= 200 && response.statusCode < 300;
      responseText = await response.body.text();
    } finally {
      await dispatcher.close();
    }
  } else {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers,
      body,
      next: { revalidate: 300 },
    });
    ok = response.ok;
    responseText = await response.text();
  }

  const result = JSON.parse(responseText) as GraphQLResponse;
  const calendar = result.data?.user?.contributionsCollection.contributionCalendar;

  if (!ok || !calendar || result.errors?.length) {
    throw new Error(result.errors?.map(error => error.message).join('; ') || 'GitHub GraphQL request failed.');
  }

  const contributions = calendar.weeks
    .flatMap(week => week.contributionDays)
    .filter(day => day.date >= from && day.date <= to)
    .map(day => ({
      date: day.date,
      count: day.contributionCount,
      level: CONTRIBUTION_LEVELS[day.contributionLevel] ?? 0,
    }));

  return {
    username,
    from,
    to,
    total: calendar.totalContributions,
    contributions,
    includesPrivate: true,
  };
}

async function loadContributionHtml(url: URL) {
  const proxyUrl = process.env.HTTPS_PROXY ?? process.env.https_proxy;

  if (proxyUrl) {
    const dispatcher = new ProxyAgent(proxyUrl);
    try {
      const response = await undiciRequest(url, {
        dispatcher,
        headers: GITHUB_HEADERS,
      });
      return { ok: response.statusCode >= 200 && response.statusCode < 300, html: await response.body.text() };
    } finally {
      await dispatcher.close();
    }
  }

  const response = await fetch(url, {
    headers: GITHUB_HEADERS,
    next: { revalidate: 300 },
  });
  return { ok: response.ok, html: await response.text() };
}

function parseContributionDays(html: string): ContributionDay[] {
  const days: ContributionDay[] = [];
  const cellPattern = /<td\b(?=[^>]*class="[^"]*ContributionCalendar-day[^"]*")[^>]*>[\s\S]*?<\/td>\s*<tool-tip\b[^>]*>([\s\S]*?)<\/tool-tip>/gi;

  for (const match of html.matchAll(cellPattern)) {
    const cell = match[0];
    const date = cell.match(/data-date="(\d{4}-\d{2}-\d{2})"/i)?.[1];
    const level = Number(cell.match(/data-level="([0-4])"/i)?.[1] ?? 0);
    const tooltip = match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const count = Number(tooltip.match(/([\d,]+) contributions?/i)?.[1].replace(/,/g, '') ?? 0);

    if (date) days.push({ date, count, level });
  }

  return days;
}

export async function GET(request: NextRequest) {
  const username = request.nextUrl.searchParams.get('username')?.trim() ?? '';

  if (!USERNAME_PATTERN.test(username)) {
    return Response.json({ error: 'GitHub username is invalid.' }, { status: 400 });
  }

  const contributionsUrl = new URL(`https://github.com/users/${username}/contributions`);

  try {
    const token = process.env.GITHUB_TOKEN?.trim();
    if (token) {
      const authenticatedData = await loadAuthenticatedContributions(username, token);
      return Response.json(authenticatedData, {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' },
      });
    }

    const githubResponse = await loadContributionHtml(contributionsUrl);

    if (!githubResponse.ok) {
      return Response.json({ error: 'GitHub contribution data is unavailable.' }, { status: 502 });
    }

    const html = githubResponse.html;
    const allContributions = parseContributionDays(html);

    if (allContributions.length === 0) {
      return Response.json({ error: 'No GitHub contribution calendar was found.' }, { status: 502 });
    }

    const sortedContributions = allContributions.sort((a, b) => a.date.localeCompare(b.date));
    const to = html.match(/data-to="(\d{4}-\d{2}-\d{2})/i)?.[1]
      ?? sortedContributions.at(-1)?.date;

    if (!to) {
      return Response.json({ error: 'GitHub contribution date range was not found.' }, { status: 502 });
    }

    const fromDate = new Date(`${to}T00:00:00Z`);
    fromDate.setUTCDate(fromDate.getUTCDate() - 364);
    const from = fromDate.toISOString().slice(0, 10);
    const contributions = sortedContributions.filter(day => day.date >= from && day.date <= to);
    const total = contributions.reduce((sum, day) => sum + day.count, 0);

    return Response.json(
      { username, from, to, total, contributions, includesPrivate: false },
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' } },
    );
  } catch (error) {
    console.error('Failed to load GitHub contributions:', error);
    return Response.json({ error: 'Failed to connect to GitHub.' }, { status: 502 });
  }
}
