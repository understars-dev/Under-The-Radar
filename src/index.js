import { readGameFilters } from './game-filters.js';

async function getGames(request, env) {
  if (!env.DB) {
    return Response.json(
      {
        error: 'D1 binding DB is not configured.'
      },
      { status: 500 }
    );
  }

  const params = new URL(request.url).searchParams;

  // -----------------------------
  // Search filters
  // -----------------------------

  const { title, genre, minReviews, maxReviews, minPositive, maxPositive, releaseFrom, releaseTo } = readGameFilters(params);

  // -----------------------------
  // SQL filters
  // -----------------------------

  const where = `
    total_reviews IS NOT NULL
    AND total_reviews >= ?
    AND total_reviews <= ?

    AND positive_percent IS NOT NULL
    AND positive_percent >= ?
    AND positive_percent <= ?

    AND (
      release_date IS NULL
      OR release_date >= ?
    )

    AND (
      release_date IS NULL
      OR release_date <= ?
    )

    AND (
      ? = ''
      OR lower(name) LIKE '%' || lower(?) || '%'
    )

    AND (
      ? = ''
      OR lower(COALESCE(genres, '')) LIKE '%' || lower(?) || '%'
    )
  `;

  const binds = [
    minReviews,
    maxReviews,

    minPositive,
    maxPositive,

    releaseFrom,
    releaseTo,

    title,
    title,

    genre,
    genre
  ];

  // -----------------------------
  // Total number of matching games
  // -----------------------------

  const countResult = await env.DB
    .prepare(`
      SELECT COUNT(*) AS total
      FROM games
      WHERE ${where}
    `)
    .bind(...binds)
    .first();

  // -----------------------------
  // Games
  // -----------------------------

  const result = await env.DB
    .prepare(`
      SELECT
        app_id AS id,
        name,
        release_date AS release,
        genres,
        positive_percent AS positive,
        total_reviews AS reviews

      FROM games

      WHERE ${where}

      ORDER BY
        positive_percent DESC,
        total_reviews ASC

      LIMIT 100
    `)
    .bind(...binds)
    .all();

  // -----------------------------
  // Format response for app.js
  // -----------------------------

  const games = (result.results || []).map(game => ({
    id: game.id,
    name: game.name,
    release: game.release,
    genres: game.genres,

    positive: game.positive,
    reviews: game.reviews,

    // Current frontend expects price.
    // Price isn't stored in our D1 database.
    price: '—',

    // Steam CDN header image.
    image: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.id}/header.jpg`,

    // Steam store page.
    url: `https://store.steampowered.com/app/${game.id}`
  }));

  return Response.json({
    games,
    total: countResult?.total || 0,
    source: 'database'
  });
}

// -----------------------------
// Cloudflare Worker
// -----------------------------

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // API
    if (url.pathname === '/api/games') {
      try {
        return await getGames(request, env);
      } catch (error) {
        console.error('GET /api/games failed:', error);

        return Response.json(
          {
            error: 'Database request failed.'
          },
          { status: 500 }
        );
      }
    }

    // Frontend / static files
    return env.ASSETS.fetch(request);
  }
};