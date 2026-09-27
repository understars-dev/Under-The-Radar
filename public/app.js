const $ = (id) => document.getElementById(id);
const format = new Intl.NumberFormat('ru-RU');
const reviews = $('reviews'), positive = $('positive'), reviewsMinRange = $('reviews-min-range'), positiveMaxRange = $('positive-max-range'), reviewsNumber = $('reviews-number'), reviewsMin = $('reviews-min'), positiveNumber = $('positive-number'), positiveMax = $('positive-max'), button = $('search-button'), results = $('results');

function updateLabels() {
  $('reviews-output').textContent = `от ${format.format(reviewsMin.value)} до ${format.format(reviews.value)}`;
  $('reviews-min-copy').textContent = format.format(reviewsMin.value);
  $('reviews-copy').textContent = format.format(reviews.value);
  $('positive-output').textContent = `от ${positive.value} до ${positiveMax.value}%`;
  $('positive-copy').textContent = positive.value;
  $('positive-max-copy').textContent = positiveMax.value;
}
function syncRange(range, number) { range.addEventListener('input', () => { number.value = range.value; updateLabels(); }); number.addEventListener('input', () => { if (number.value !== '') { range.value = number.value; updateLabels(); } }); }
function syncManual(slider, number) {
  slider.addEventListener('input', () => { number.value = slider.value; updateLabels(); });
  number.addEventListener('input', () => { if (number.value === '') return; slider.value = Math.min(+slider.max, Math.max(+slider.min, +number.value)); updateLabels(); });
  number.addEventListener('change', () => { if (number.value === '') number.value = slider.value; });
}
function setLoading() {
  results.innerHTML = '<div class="loading"><i></i><p>Ищем тихие хиты в Steam…</p></div>';
  button.disabled = true; button.innerHTML = 'ИЩЕМ… <span>◌</span>';
}
function renderGames(games, source = 'database', total = games.length) {
  $('result-title').textContent = games.length ? 'Находки для вашего радара' : 'Ничего не найдено';
  const sourceLabel = 'Источник: локальная БД';
  $('results-meta').textContent = total ? `${format.format(total)} игр соответствует вашим фильтрам · ${sourceLabel}` : `${sourceLabel} · попробуйте изменить фильтры`;
  results.innerHTML = '';
  if (!games.length) { results.innerHTML = '<div class="empty-state"><div class="radar-icon">⌁</div><h3>Радар пока молчит</h3><p>Ослабьте фильтры — редкие игры часто остаются за пределами выборки.</p></div>'; return; }
  const template = $('game-template');
  games.forEach(game => {
    const node = template.content.cloneNode(true);
    const link = node.querySelectorAll('a'); link.forEach(a => a.href = game.url);
    const image = node.querySelector('img'); image.src = game.image; image.alt = game.name; image.onerror = () => image.closest('.cover-link').classList.add('missing-image');
    node.querySelector('h3').textContent = game.name;
    node.querySelector('.price').textContent = game.price;
    node.querySelector('.rating b').textContent = `${game.positive}%`;
    node.querySelector('.reviews-count').textContent = `${format.format(game.reviews)} отзывов`;
    node.querySelector('.release').textContent = game.release ? `Релиз: ${game.release}` : 'Steam';
    results.append(node);
  });
}
async function search() {
  setLoading();
  const params = new URLSearchParams({ q: $('query').value, genre: $('genre').value, min: reviewsMin.value, max: reviewsNumber.value || reviews.value, positive: positiveNumber.value || positive.value, positiveMax: positiveMax.value, releaseFrom: $('release-from').value, releaseTo: $('release-to').value });
  try { const response = await fetch(`/api/games?${params}`); const data = await response.json(); if (!response.ok) throw new Error(data.error); renderGames(data.games, data.source, data.total); }
  catch (error) { results.innerHTML = `<div class="empty-state"><div class="radar-icon">!</div><h3>Не удалось выполнить поиск в БД</h3><p>${error.message || 'Проверьте, что сервер запущен на localhost:3000.'}</p></div>`; $('results-meta').textContent = 'Ошибка загрузки'; }
  finally { button.disabled = false; button.innerHTML = 'НАЙТИ ИГРЫ <span>→</span>'; }
}
syncManual(reviews, reviewsNumber); syncManual(positive, positiveNumber); syncRange(reviewsMinRange, reviewsMin); syncRange(positiveMaxRange, positiveMax);
reviewsMin.addEventListener('input', updateLabels); positiveMax.addEventListener('input', updateLabels);
button.addEventListener('click', search);
$('query').addEventListener('keydown', e => { if (e.key === 'Enter') search(); });
updateLabels();
const today = new Date();
const thirtyDaysAgo = new Date(today);
thirtyDaysAgo.setDate(today.getDate() - 30);
const toDateInput = date => date.toISOString().slice(0, 10);
if (!$('release-from').value) $('release-from').value = toDateInput(thirtyDaysAgo);
if (!$('release-to').value) $('release-to').value = toDateInput(today);

const favoritesGrid = $('favorites-grid'), favoriteModal = $('favorite-modal'), favoriteQuery = $('favorite-query'), favoriteResults = $('favorite-results');
let favoriteSlot = 0;
function getFavorites() { try { return JSON.parse(localStorage.getItem('under-radar-favorites') || '[]'); } catch { return []; } }
function saveFavorites(items) { localStorage.setItem('under-radar-favorites', JSON.stringify(items)); }
function renderFavorites() {
  const items = getFavorites(); favoritesGrid.innerHTML = '';
  const showTitles = $('show-game-titles').checked;
  for (let index = 0; index < 9; index++) {
    const game = items[index]; const cell = document.createElement('button'); cell.className = `favorite-cell${game ? ' filled' : ''}`;
    if (game) cell.innerHTML = `<img src="${game.image}" alt="">${showTitles ? `<span>${game.name}</span>` : ''}<i>×</i>`;
    else cell.innerHTML = '<strong>+</strong><span>ВЫБРАТЬ ИГРУ</span>';
    cell.addEventListener('click', event => { if (game && event.target.tagName === 'I') { items.splice(index, 1); saveFavorites(items); renderFavorites(); } else { favoriteSlot = index; favoriteModal.hidden = false; favoriteQuery.value = ''; favoriteResults.innerHTML = ''; favoriteQuery.focus(); } });
    favoritesGrid.append(cell);
  }
}
async function favoriteSearch() {
  const query = favoriteQuery.value.trim(); if (query.length < 2) { favoriteResults.innerHTML = ''; return; }
  const params = new URLSearchParams({ q: query, min: 0, max: 100000000, positive: 0, positiveMax: 100, releaseFrom: '', releaseTo: '' });
  try { const response = await fetch(`/api/games?${params}`); const data = await response.json(); if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`); favoriteResults.innerHTML = (data.games || []).slice(0, 8).map(game => `<button class="favorite-result" data-game='${JSON.stringify(game).replace(/'/g, '&#39;')}'><img src="${game.image}" alt=""><span>${game.name}</span></button>`).join('') || '<p class="favorite-empty">Ничего не найдено</p>'; favoriteResults.querySelectorAll('[data-game]').forEach(item => item.addEventListener('click', () => { const games = getFavorites(); games[favoriteSlot] = JSON.parse(item.dataset.game); saveFavorites(games); favoriteModal.hidden = true; renderFavorites(); })); } catch (error) { favoriteResults.innerHTML = `<p class="favorite-empty">Не удалось выполнить поиск: ${error.message}</p>`; }
}
document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => { document.querySelectorAll('.tab').forEach(item => item.classList.toggle('is-active', item === tab)); $('discover-tab').hidden = tab.dataset.tab !== 'discover'; $('favorites-tab').hidden = tab.dataset.tab !== 'favorites'; if (tab.dataset.tab === 'favorites') renderFavorites(); }));
favoriteQuery.addEventListener('input', favoriteSearch); $('favorite-close').addEventListener('click', () => favoriteModal.hidden = true); favoriteModal.addEventListener('click', event => { if (event.target === favoriteModal) favoriteModal.hidden = true; }); renderFavorites();

async function downloadCollage() {
  const games = getFavorites();
  const showTitles = $('show-game-titles').checked;
  const tileWidth = 600, gap = 24, outer = 24, headerHeight = 64;
  const gridWidth = tileWidth * 3 + gap * 2;
  const canvas = document.createElement('canvas');
  canvas.width = gridWidth + outer * 2;
  canvas.height = headerHeight + outer * 2 + (tileWidth * 9 / 16) * 3 + gap * 2;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101715'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#cbf264'; ctx.font = '500 27px "DM Mono", monospace';
  const heading = 'MY FAVOURITE GAMES'; ctx.fillText(heading, (canvas.width - ctx.measureText(heading).width) / 2, 42);

  const tileHeight = tileWidth * 9 / 16;
  const tiles = await Promise.all(games.slice(0, 9).map(async game => {
    if (!game) return null;
    const image = new Image(); image.crossOrigin = 'anonymous'; image.src = game.image;
    try { await image.decode(); return { game, image }; }
    catch { return { game, image: null }; }
  }));
  tiles.length = 9;
  for (let index = 0; index < 9; index++) {
    const game = games[index];
    const x = outer + (index % 3) * (tileWidth + gap);
    const y = headerHeight + outer + Math.floor(index / 3) * (tileHeight + gap);
    ctx.fillStyle = '#0d1512'; ctx.fillRect(x, y, tileWidth, tileHeight);
    const tile = tiles[index];
    if (tile?.image) {
      // Match the site's .favorite-cell image geometry: object-fit: contain.
      const scale = Math.min(tileWidth / tile.image.naturalWidth, tileHeight / tile.image.naturalHeight);
      const width = tile.image.naturalWidth * scale, height = tile.image.naturalHeight * scale;
      ctx.drawImage(tile.image, x + (tileWidth - width) / 2, y + (tileHeight - height) / 2, width, height);
    }
    if (game && showTitles) {
      const gradient = ctx.createLinearGradient(0, y + tileHeight - 95, 0, y + tileHeight);
      gradient.addColorStop(0, 'rgba(8,14,12,0)'); gradient.addColorStop(1, 'rgba(8,14,12,.84)');
      ctx.fillStyle = gradient; ctx.fillRect(x, y + tileHeight - 95, tileWidth, 95);
      ctx.fillStyle = '#f0f4ea'; ctx.font = '600 22px Manrope, Arial'; ctx.textBaseline = 'alphabetic';
      let title = game.name; while (ctx.measureText(title).width > tileWidth - 36 && title.length > 4) title = `${title.slice(0, -4)}…`;
      ctx.fillText(title, x + 18, y + tileHeight - 16);
    }
  }
  canvas.toBlob(blob => {
    if (!blob) return;
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'under-the-radar-favorites.png'; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }, 'image/png');
}
$('download-collage').addEventListener('click', downloadCollage);
$('show-game-titles').addEventListener('change', renderFavorites);
