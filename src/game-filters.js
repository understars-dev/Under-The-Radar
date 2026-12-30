function numberParam(params, name, fallback, min, max) {
  const raw = params.get(name);
  const parsed = raw === null || raw.trim() === '' ? NaN : Number(raw);
  const value = Number.isFinite(parsed) ? parsed : fallback;
  return Math.min(max, Math.max(min, value));
}

// Keep the API defaults consistent across Workers and Pages. The frontend
// sends explicit bounds for discovery and favourites, so its choices remain intact.
export function readGameFilters(params) {
  const title = (params.get('q') || '').trim();
  const genre = (params.get('genre') || '').trim();
  const minReviews = numberParam(params, 'min', 0, 0, 100000000);
  const maxReviews = numberParam(params, 'max', 100, minReviews, 100000000);
  // If only the upper rating bound is supplied, respect it rather than
  // forcing the default minimum of 100 above that bound.
  const requestedMaxPositive = numberParam(params, 'positiveMax', 100, 0, 100);
  const minPositive = numberParam(params, 'positive', requestedMaxPositive, 0, 100);
  const maxPositive = numberParam(params, 'positiveMax', 100, minPositive, 100);
  const releaseFrom = params.get('releaseFrom') || '';
  const releaseTo = params.get('releaseTo') || '9999-12-31';
  return { title, genre, minReviews, maxReviews, minPositive, maxPositive, releaseFrom, releaseTo };
}
