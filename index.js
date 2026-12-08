// API - const hisseler

const API_KEY = "424ed0bf6ff95fff196ee71a8f1a5848";
const API_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";
const LOCAL_URL = "movies.json";

const PAGE_SIZE = 8;
const RECENT_LIMIT = 5;
const REVIEW_LIMIT = 20;

const STATUS_NAMES = {
  planned: "İzləyəcəyəm",
  watching: "İzləyirəm",
  watched: "İzlədim"
};

// regex

const INVALID_SEARCH = /[<>{}[\]\\|^~`@#$%*=+]/;
const NAME_REGEX = /^[A-Za-zƏəÖöÜüĞğİıŞşÇç\s]{2,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;

// kino obyekti, yt linki

function createMovie(id, title, year, genre, rating, poster, description) {
  return {
    id: id,
    title: title,
    year: year,
    genre: genre,
    rating: rating,
    poster: poster,
    description: description,
    genres: [genre],
    runtime: null,
    trailerKey: null
  };
}

function getTrailerSearchUrl(movie) {
  const query = encodeURIComponent(`${movie.title} ${movie.year} trailer`);
  return `https://www.youtube.com/results?search_query=${query}`;
}

// dom elementleri

const movieList = document.querySelector("#movie-list");
const movieTemplate = document.querySelector("#movie-template");
const watchTemplate = document.querySelector("#watch-template");
const recentTemplate = document.querySelector("#recent-template");
const reviewTemplate = document.querySelector("#review-template");

const notice = document.querySelector("#notice");
const themeBtn = document.querySelector("#theme-btn");

const searchForm = document.querySelector("#search-form");
const searchInput = document.querySelector("#search-input");
const searchHint = document.querySelector("#search-hint");
const genreSelect = document.querySelector("#genre-select");
const sortSelect = document.querySelector("#sort-select");
const favoritesOnly = document.querySelector("#favorites-only");
const favCount = document.querySelector("#fav-count");

const statusMessage = document.querySelector("#status");
const loadMoreBtn = document.querySelector("#load-more-btn");
const dropBar = document.querySelector("#drop-bar");

const recentSection = document.querySelector("#recent-section");
const recentList = document.querySelector("#recent-list");

const dialog = document.querySelector("#movie-dialog");
const dialogPosterBox = document.querySelector("#dialog-poster-box");
const dialogPoster = document.querySelector("#dialog-poster");
const dialogTitle = document.querySelector("#dialog-title");
const dialogMeta = document.querySelector("#dialog-meta");
const dialogDescription = document.querySelector("#dialog-description");
const dialogFavBtn = document.querySelector("#dialog-fav-btn");
const dialogStatus = document.querySelector("#dialog-status");
const dialogTrailer = document.querySelector("#dialog-trailer");
const closeDialogBtn = document.querySelector("#close-dialog-btn");

const reviewForm = document.querySelector("#review-form");
const reviewSuccess = document.querySelector("#review-success");
const reviewsList = document.querySelector("#reviews-list");
const reviewsAvg = document.querySelector("#reviews-avg");

/////////////////////////////////////////////////////

let useLocal = false;
let localMovies = [];
let movies = [];
const movieCache = {};

const genreNames = {};
const genreIds = {};

let watchlist = [];
let recent = [];
let reviews = {};

let currentPage = 1;
let totalPages = 1;
let requestNumber = 0;

let selectedMovieId = null;
let pushedHistory = false;

// localStorage

function storageKey(name) {
  return useLocal ? `cinestep-local-${name}` : `cinestep-${name}`;
}

function saveData(name, data) {
  localStorage.setItem(storageKey(name), JSON.stringify(data));
}

function loadData(name, defaultValue) {
  const data = localStorage.getItem(storageKey(name));

  if (!data) {
    return defaultValue;
  }

  try {
    return JSON.parse(data);
  } catch (error) {
    console.error("localStorage oxunarkən xəta:", error);
    return defaultValue;
  }
}

function loadSavedData() {
  watchlist = loadData("watchlist", []);
  recent = loadData("recent", []);
  reviews = loadData("reviews", {});
}

// cookie (tema ucun)

function setCookie(name, value, days) {
  const d = new Date();
  d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000);

  let expires = "expires=" + d.toUTCString();

  document.cookie = `${name}=${encodeURIComponent(value)};${expires};path=/`;
}

function getCookieValue(key) {
  let name = key + "=";

  let ca = document.cookie.split(";");

  for (let i = 0; i < ca.length; i++) {
    let section = ca[i].trim();

    if (section.indexOf(name) == 0) {
      return decodeURIComponent(section.substring(name.length));
    }
  }
  return "";
}

// theme

function applyTheme(theme) {
  if (theme === "light") {
    document.body.classList.add("light");
    themeBtn.textContent = "🌙 Dark";
  } else {
    document.body.classList.remove("light");
    themeBtn.textContent = "☀️ Light";
  }
}

themeBtn.addEventListener("click", () => {
  const newTheme = document.body.classList.contains("light") ? "dark" : "light";

  applyTheme(newTheme);
  setCookie("theme", newTheme, 365);
});

applyTheme(getCookieValue("theme") || "dark");

// API sorğuları (async-await)

async function sendRequest(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Server xətası: ${response.status}`);
  }

  const text = await response.text();
  return JSON.parse(text);
}

function apiUrl(path, params) {
  let url = `${API_URL}${path}?api_key=${API_KEY}&language=en-US`;

  if (params) {
    url += `&${params}`;
  }
  return url;
}

function createMovieFromApi(item) {
  let genres = [];

  if (item.genres) {
    genres = item.genres.map(g => g.name);
  } else if (item.genre_ids) {
    genres = item.genre_ids
      .map(id => genreNames[id])
      .filter(name => name !== undefined);
  }

  const movie = createMovie(
    item.id,
    item.title,
    item.release_date ? item.release_date.substring(0, 4) : "—",
    genres.length > 0 ? genres[0] : "Digər",
    item.vote_average ? Number(item.vote_average.toFixed(1)) : 0,
    item.poster_path ? IMAGE_URL + item.poster_path : "",
    item.overview || "Təsvir yoxdur."
  );

  if (genres.length > 0) {
    movie.genres = genres;
  }

  if (item.runtime) {
    movie.runtime = item.runtime;
  }

  if (item.videos) {
    const videos = item.videos.results;
    const trailer =
      videos.find(v => v.site === "YouTube" && v.type === "Trailer") ||
      videos.find(v => v.site === "YouTube");

    if (trailer) {
      movie.trailerKey = trailer.key;
    }
  }

  movieCache[movie.id] = movie;
  return movie;
}

async function fetchMovieById(id) {
  const data = await sendRequest(apiUrl(`/movie/${id}`, "append_to_response=videos"));
  return createMovieFromApi(data);
}

// sayt acilan zaman

async function init() {
  if (!API_KEY) {
    await startLocalMode("API key yazılmayıb, filmlər lokal movies.json faylından göstərilir.");
    return;
  }

  showStatus("Filmlər yüklənir...", "loading");

  try {
    const data = await sendRequest(apiUrl("/genre/movie/list"));

    data.genres.forEach(genre => {
      genreNames[genre.id] = genre.name;
      genreIds[genre.name] = genre.id;
    });

    fillGenres(data.genres.map(genre => genre.name));
  } catch (error) {
    console.error(error);
    await startLocalMode("API ilə əlaqə qurmaq alınmadı, filmlər lokal movies.json faylından göstərilir.");
    return;
  }

  startApp();
}

async function startLocalMode(message) {
  useLocal = true;

  notice.textContent = message;
  notice.hidden = false;

  showStatus("Filmlər yüklənir...", "loading");

  try {
    const data = await sendRequest(LOCAL_URL);

    localMovies = data.map(item => {
      const movie = createMovie(
        item.id,
        item.title,
        item.year,
        item.genre,
        item.rating,
        item.poster,
        item.description
      );
      movieCache[movie.id] = movie;
      return movie;
    });

    const genres = localMovies
      .map(movie => movie.genre)
      .filter((genre, index, arr) => arr.indexOf(genre) === index);

    fillGenres(genres);
  } catch (error) {
    console.error(error);
    showStatus("Filmləri yükləmək mümkün olmadı. Zəhmət olmasa bir az sonra yenidən cəhd edin.", "error");
    return;
  }

  startApp();
}

function startApp() {
  loadSavedData();

  renderBoard();
  renderRecent();
  renderStatistics();

  loadMovies(1);
  openMovieFromUrl();
}

function fillGenres(genres) {
  genres.forEach(genre => {
    const option = document.createElement("option");
    option.value = genre;
    option.textContent = genre;
    genreSelect.append(option);
  });
}

// status

function showStatus(text, type) {
  statusMessage.textContent = text;
  statusMessage.dataset.type = type;
  statusMessage.hidden = false;
}

function hideStatus() {
  statusMessage.hidden = true;
}

// filmleri yuklemek

function validateSearch(text) {
  if (INVALID_SEARCH.test(text)) {
    searchHint.textContent = "Axtarışda <, >, {, }, @, #, $ kimi xüsusi simvollar ola bilməz";
    return false;
  }

  if (text.length === 1) {
    searchHint.textContent = "Axtarış üçün ən azı 2 simvol yazın";
  } else {
    searchHint.textContent = "";
  }
  return true;
}

function filterMovies(list) {
  const text = searchInput.value.trim().toLowerCase();
  const genre = genreSelect.value;

  return list.filter(movie => {
    const matchText = text.length < 2 || movie.title.toLowerCase().includes(text);
    const matchGenre = genre === "all" || movie.genres.includes(genre);

    return matchText && matchGenre;
  });
}

async function loadMovies(page) {
  const text = searchInput.value.trim();
  const genre = genreSelect.value;

  if (!validateSearch(text)) {
    return;
  }

  if (favoritesOnly.checked) {
    renderMovies();
    return;
  }

  if (useLocal) {
    const filtered = filterMovies(localMovies);

    currentPage = page;
    totalPages = Math.ceil(filtered.length / PAGE_SIZE);
    movies = filtered.slice(0, page * PAGE_SIZE);

    renderMovies();
    return;
  }

  let url;

  if (text.length >= 2) {
    url = apiUrl("/search/movie", `query=${encodeURIComponent(text)}&page=${page}`);
  } else if (genre !== "all") {
    url = apiUrl("/discover/movie", `with_genres=${genreIds[genre]}&sort_by=popularity.desc&page=${page}`);
  } else {
    url = apiUrl("/movie/popular", `page=${page}`);
  }

  requestNumber++;
  const myRequest = requestNumber;

  if (page === 1) {
    movieList.replaceChildren();
    loadMoreBtn.hidden = true;
    showStatus("Filmlər yüklənir...", "loading");
  } else {
    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = "Yüklənir...";
  }

  try {
    const data = await sendRequest(url);

    if (myRequest !== requestNumber) {
      return;
    }

    const newMovies = data.results
      .map(item => createMovieFromApi(item))
      .filter(movie => page === 1 || !movies.some(old => old.id === movie.id));

    movies = page === 1 ? newMovies : [...movies, ...newMovies];
    currentPage = data.page;
    totalPages = data.total_pages;

    renderMovies();
  } catch (error) {
    if (myRequest !== requestNumber) {
      return;
    }

    console.error(error);
    resetLoadMoreBtn();

    if (page === 1) {
      showStatus("Filmləri yükləmək mümkün olmadı. İnternet bağlantınızı yoxlayıb yenidən cəhd edin.", "error");
    } else {
      alert("Növbəti səhifəni yükləmək mümkün olmadı. Yenidən cəhd edin.");
    }
  }
}

function debounce(callback, delay = 300) {
  let timerId;

  return function (...args) {
    clearTimeout(timerId);

    timerId = setTimeout(() => {
      callback(...args);
    }, delay);
  };
}

// kartlari gostermek

function resetLoadMoreBtn() {
  loadMoreBtn.disabled = false;
  loadMoreBtn.textContent = "Daha çox göstər";
}

function renderMovies() {
  let list;

  if (favoritesOnly.checked) {
    list = filterMovies(watchlist);
  } else if (!useLocal && genreSelect.value !== "all") {
    list = movies.filter(movie => movie.genres.includes(genreSelect.value));
  } else {
    list = movies;
  }

  const result = [...list];

  if (sortSelect.value === "rating-desc") {
    result.sort((a, b) => b.rating - a.rating);
  } else if (sortSelect.value === "rating-asc") {
    result.sort((a, b) => a.rating - b.rating);
  }

  movieList.replaceChildren();
  favCount.textContent = watchlist.length;

  resetLoadMoreBtn();
  loadMoreBtn.hidden = favoritesOnly.checked || currentPage >= totalPages;

  if (result.length === 0) {
    showStatus("Film tapılmadı", "empty");
    return;
  }

  hideStatus();

  result.forEach(movie => {
    const card = createMovieCard(movie);
    movieList.append(card);
  });
}

function setPoster(box, img, movie) {
  if (!movie.poster) {
    box.classList.add("no-poster");
    img.removeAttribute("src");
    return;
  }

  box.classList.remove("no-poster");
  img.src = movie.poster;
  img.alt = movie.title;

  img.addEventListener("error", () => {
    box.classList.add("no-poster");
  });
}

function createMovieCard(movie) {
  const fragment = movieTemplate.content.cloneNode(true);

  const card = fragment.querySelector(".movie-card");
  card.dataset.id = movie.id;

  setPoster(card.querySelector(".poster-box"), card.querySelector(".poster"), movie);

  card.querySelector(".movie-title").textContent = movie.title;
  card.querySelector(".genre").textContent = movie.genre;
  card.querySelector(".year").textContent = movie.year;
  card.querySelector(".rating").textContent = `★ ${movie.rating}`;

  const favBtn = card.querySelector(".fav-btn");
  updateFavButton(favBtn, movie.id, false);

  favBtn.addEventListener("click", event => {
    event.stopPropagation();
    toggleWatchlist(movie.id);
  });

  card.addEventListener("click", () => {
    openDetails(movie.id, true);
  });

  card.addEventListener("dragstart", event => {
    event.dataTransfer.setData("text/plain", movie.id);
    event.dataTransfer.effectAllowed = "copyMove";

    card.classList.add("dragging");
    document.body.classList.add("dragging-card");
  });

  card.addEventListener("dragend", () => {
    card.classList.remove("dragging");
    document.body.classList.remove("dragging-card");
  });

  return card;
}

// watch lkist

function getMovieData(id) {
  return movieCache[id] || watchlist.find(movie => movie.id === id);
}

function isInWatchlist(id) {
  return watchlist.some(movie => movie.id === id);
}

function addToWatchlist(id, status = "planned") {
  if (isInWatchlist(id)) {
    return;
  }

  const movie = getMovieData(id);

  if (!movie) {
    return;
  }

  watchlist.push({
    ...movie,
    status: status,
    addedAt: new Date().toISOString()
  });

  saveWatchlist();
}

function updateWatchItem(id, data) {
  watchlist = watchlist.map(movie => {
    if (movie.id === id) {
      return {
        ...movie,
        ...data
      };
    }
    return movie;
  });

  saveWatchlist();
}

function removeFromWatchlist(id, askConfirm) {
  const movie = watchlist.find(m => m.id === id);

  if (!movie) {
    return;
  }

  if (askConfirm) {
    const isConfirmed = confirm(`"${movie.title}" izləmə siyahısından silinsin?`);

    if (!isConfirmed) {
      return;
    }
  }

  watchlist = watchlist.filter(m => m.id !== id);
  saveWatchlist();
}

function toggleWatchlist(id) {
  if (isInWatchlist(id)) {
    removeFromWatchlist(id, false);
  } else {
    addToWatchlist(id);
  }
}

function moveMovie(id, newStatus) {
  const movie = watchlist.find(m => m.id === id);

  if (!movie) {
    addToWatchlist(id, newStatus);
    return;
  }

  if (movie.status === newStatus) {
    return;
  }

  updateWatchItem(id, {
    status: newStatus
  });
}

function saveWatchlist() {
  saveData("watchlist", watchlist);

  renderMovies();
  renderBoard();
  renderStatistics();

  if (selectedMovieId !== null) {
    updateFavButton(dialogFavBtn, selectedMovieId, true);
    updateDialogStatus(selectedMovieId);
  }
}

function updateFavButton(button, id, isBig) {
  const active = isInWatchlist(id);

  if (isBig) {
    button.textContent = active ? "♥ Siyahıdan çıxar" : "♡ Siyahıya əlavə et";
  } else {
    button.textContent = active ? "♥" : "♡";
  }

  if (active) {
    button.classList.add("active");
  } else {
    button.classList.remove("active");
  }
}

// kanban

function renderBoard() {
  const columns = document.querySelectorAll(".column");

  columns.forEach(column => {
    const list = column.querySelector(".watch-list");
    const status = column.dataset.status;

    const columnMovies = watchlist.filter(movie => movie.status === status);

    list.replaceChildren();
    column.querySelector(".column-count").textContent = columnMovies.length;

    columnMovies.forEach(movie => {
      list.append(createWatchCard(movie));
    });
  });
}

function createWatchCard(movie) {
  const fragment = watchTemplate.content.cloneNode(true);

  const card = fragment.querySelector(".watch-card");
  card.dataset.id = movie.id;

  const poster = card.querySelector(".watch-poster");
  if (movie.poster) {
    poster.src = movie.poster;
    poster.alt = movie.title;
  } else {
    poster.hidden = true;
  }

  card.querySelector(".watch-title").textContent = movie.title;
  card.querySelector(".watch-meta").textContent = `${movie.year} • ★ ${movie.rating}`;

  card.querySelector(".remove-btn").addEventListener("click", event => {
    event.stopPropagation();
    removeFromWatchlist(movie.id, true);
  });

  card.addEventListener("click", () => {
    openDetails(movie.id, true);
  });

  card.addEventListener("dragstart", event => {
    event.dataTransfer.setData("text/plain", movie.id);
    event.dataTransfer.effectAllowed = "move";
    card.classList.add("dragging");
  });

  card.addEventListener("dragend", () => {
    card.classList.remove("dragging");
  });

  return card;
}

// drag-drop

function initializeDragAndDrop() {
  const columns = document.querySelectorAll(".column");

  columns.forEach(column => {
    column.addEventListener("dragover", event => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      column.classList.add("drag-over");
    });

    column.addEventListener("dragleave", event => {
      if (!column.contains(event.relatedTarget)) {
        column.classList.remove("drag-over");
      }
    });

    column.addEventListener("drop", event => {
      event.preventDefault();
      column.classList.remove("drag-over");

      const id = Number(event.dataTransfer.getData("text/plain"));
      const newStatus = column.dataset.status;

      moveMovie(id, newStatus);
    });
  });

  dropBar.addEventListener("dragover", event => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    dropBar.classList.add("drag-over");
  });

  dropBar.addEventListener("dragleave", () => {
    dropBar.classList.remove("drag-over");
  });

  dropBar.addEventListener("drop", event => {
    event.preventDefault();
    dropBar.classList.remove("drag-over");
    document.body.classList.remove("dragging-card");

    const id = Number(event.dataTransfer.getData("text/plain"));
    addToWatchlist(id);
  });
}

initializeDragAndDrop();

// statistika

function renderStatistics() {
  const total = watchlist.length;

  const watched = watchlist.filter(movie => {
    return movie.status === "watched";
  }).length;

  let ratingSum = 0;
  const genreCount = {};

  watchlist.forEach(movie => {
    ratingSum += movie.rating;
    genreCount[movie.genre] = (genreCount[movie.genre] || 0) + 1;
  });

  let topGenre = "—";
  let topCount = 0;

  for (let genre in genreCount) {
    if (genreCount[genre] > topCount) {
      topCount = genreCount[genre];
      topGenre = genre;
    }
  }

  document.querySelector("#stat-total").textContent = total;
  document.querySelector("#stat-watched").textContent = watched;
  document.querySelector("#stat-rating").textContent =
    total > 0 ? `★ ${(ratingSum / total).toFixed(1)}` : "—";
  document.querySelector("#stat-genre").textContent = topGenre;
}

// detail modal

function fillDialog(movie) {
  setPoster(dialogPosterBox, dialogPoster, movie);

  dialogTitle.textContent = movie.title;

  let meta = `${movie.year} • ${movie.genres.join(", ")} • ★ ${movie.rating}`;
  if (movie.runtime) {
    meta += ` • ${movie.runtime} dəq`;
  }
  dialogMeta.textContent = meta;

  dialogDescription.textContent = movie.description;
  dialogFavBtn.hidden = false;
  updateFavButton(dialogFavBtn, movie.id, true);
  updateDialogStatus(movie.id);
}

function updateDialogStatus(id) {
  const movie = watchlist.find(m => m.id === id);

  if (movie) {
    dialogStatus.hidden = false;
    dialogStatus.value = movie.status;
  } else {
    dialogStatus.hidden = true;
  }
}

function showTrailer(movie) {
  dialogTrailer.replaceChildren();

  if (movie.trailerKey) {
    const iframe = document.createElement("iframe");
    iframe.src = `https://www.youtube.com/embed/${movie.trailerKey}`;
    iframe.title = `${movie.title} trailer`;
    iframe.allowFullscreen = true;
    dialogTrailer.append(iframe);
  } else {
    const link = document.createElement("a");
    link.className = "trailer-link";
    link.href = getTrailerSearchUrl(movie);
    link.target = "_blank";
    link.textContent = "▶ Treyleri YouTube-da axtar";
    dialogTrailer.append(link);
  }
}

async function openDetails(id, addToHistory) {
  const cached = getMovieData(id);

  if (useLocal && !cached) {
    showStatus("Bu ID ilə film tapılmadı", "error");
    return;
  }

  selectedMovieId = id;

  if (cached) {
    fillDialog(cached);
  } else {
    dialogPosterBox.classList.add("no-poster");
    dialogTitle.textContent = "Yüklənir...";
    dialogMeta.textContent = "";
    dialogDescription.textContent = "";
    dialogFavBtn.hidden = true;
    dialogStatus.hidden = true;
  }

  resetReviewForm();
  renderReviews(id);

  if (!dialog.open) {
    dialog.showModal();
  }

  if (addToHistory) {
    history.pushState({ id: id }, "", `?id=${id}`);
    pushedHistory = true;
  }

  if (useLocal) {
    showTrailer(cached);
    addToRecent(cached);
    return;
  }

  dialogTrailer.textContent = "Treyler yüklənir...";

  try {
    const movie = await fetchMovieById(id);

    if (selectedMovieId !== id) {
      return;
    }

    fillDialog(movie);
    showTrailer(movie);
    addToRecent(movie);
  } catch (error) {
    console.error(error);

    if (selectedMovieId !== id) {
      return;
    }

    if (cached) {
      showTrailer(cached);
    } else {
      dialogTitle.textContent = "Film tapılmadı";
      dialogDescription.textContent = "Bu film haqqında məlumatı yükləmək mümkün olmadı.";
      dialogTrailer.replaceChildren();
    }
  }
}

dialogFavBtn.addEventListener("click", () => {
  toggleWatchlist(selectedMovieId);
});

dialogStatus.addEventListener("change", () => {
  updateWatchItem(selectedMovieId, {
    status: dialogStatus.value
  });
});

closeDialogBtn.addEventListener("click", () => {
  dialog.close();
});

dialog.addEventListener("close", () => {
  selectedMovieId = null;
  dialogTrailer.replaceChildren();
  resetReviewForm();

  if (!getIdFromUrl()) {
    return;
  }

  if (pushedHistory) {
    pushedHistory = false;
    history.back();
  } else {
    history.replaceState(null, "", location.pathname);
  }
});

// rey formu (validation olan hisse) 

function validateReview(data) {
  const errors = {};

  if (!NAME_REGEX.test(data.name.trim())) {
    errors.name = "Ad yalnız hərflərdən ibarət olmalıdır (2-30 simvol)";
  }

  if (!EMAIL_REGEX.test(data.email.trim())) {
    errors.email = "E-poçt düzgün formatda deyil (məs: ad@mail.com)";
  }

  if (!data.stars) {
    errors.stars = "Qiymət seçin";
  }

  const comment = data.comment.trim();

  if (comment.length < 10) {
    errors.comment = "Rəy ən azı 10 simvol olmalıdır";
  } else if (comment.length > 200) {
    errors.comment = "Rəy 200 simvoldan uzun ola bilməz";
  }

  return errors;
}

function showFieldError(field, message) {
  const input = reviewForm[field];
  const errorElement = reviewForm.querySelector(`.field-error[data-field="${field}"]`);

  errorElement.textContent = message;

  if (message) {
    input.classList.add("invalid");
    input.classList.remove("valid");
  } else {
    input.classList.remove("invalid");
    input.classList.add("valid");
  }
}

function resetReviewForm() {
  reviewForm.reset();
  reviewSuccess.textContent = "";

  reviewForm.querySelectorAll(".field-error").forEach(element => {
    element.textContent = "";
  });

  reviewForm.querySelectorAll(".invalid, .valid").forEach(element => {
    element.classList.remove("invalid", "valid");
  });
}

reviewForm.addEventListener("submit", event => {
  event.preventDefault();

  const formData = new FormData(reviewForm);
  const reviewData = Object.fromEntries(formData);

  const errors = validateReview(reviewData);
  const fields = ["name", "email", "stars", "comment"];

  fields.forEach(field => {
    showFieldError(field, errors[field] || "");
  });

  if (Object.keys(errors).length > 0) {
    reviewSuccess.textContent = "";
    return;
  }

  const review = {
    id: crypto.randomUUID(),
    name: reviewData.name.trim(),
    stars: Number(reviewData.stars),
    comment: reviewData.comment.trim(),
    date: new Date().toLocaleDateString("az-AZ")
  };

  const movieReviews = reviews[selectedMovieId] || [];
  movieReviews.unshift(review);
  reviews[selectedMovieId] = movieReviews.slice(0, REVIEW_LIMIT);

  saveData("reviews", reviews);

  resetReviewForm();
  reviewSuccess.textContent = "✅ Rəyiniz əlavə olundu. Təşəkkürlər!";
  renderReviews(selectedMovieId);
});

reviewForm.addEventListener("input", event => {
  const field = event.target.name;

  if (event.target.classList.contains("invalid")) {
    showFieldError(field, "");
  }
});

function renderReviews(id) {
  const movieReviews = reviews[id] || [];

  reviewsList.replaceChildren();

  if (movieReviews.length === 0) {
    reviewsAvg.textContent = "";

    const empty = document.createElement("p");
    empty.className = "reviews-empty";
    empty.textContent = "Hələ rəy yoxdur. İlk rəyi siz yazın!";
    reviewsList.append(empty);
    return;
  }

  let starsSum = 0;

  movieReviews.forEach(review => {
    starsSum += review.stars;

    const fragment = reviewTemplate.content.cloneNode(true);
    const item = fragment.querySelector(".review");

    item.querySelector(".review-name").textContent = review.name;
    item.querySelector(".review-stars").textContent =
      "★".repeat(review.stars) + "☆".repeat(5 - review.stars);
    item.querySelector(".review-date").textContent = review.date;
    item.querySelector(".review-text").textContent = review.comment;

    reviewsList.append(item);
  });

  const average = (starsSum / movieReviews.length).toFixed(1);
  reviewsAvg.textContent = `★ ${average} (${movieReviews.length} rəy)`;
}

// BOM

function getIdFromUrl() {
  const params = new URLSearchParams(location.search);
  const id = params.get("id");

  return id ? Number(id) : null;
}

function openMovieFromUrl() {
  const id = getIdFromUrl();

  if (id) {
    openDetails(id, false);
  }
}

window.addEventListener("popstate", () => {
  pushedHistory = false;

  const id = getIdFromUrl();

  if (id) {
    openDetails(id, false);
  } else if (dialog.open) {
    dialog.close();
  }
});

// son baxilan filmler

function addToRecent(movie) {
  recent = recent.filter(item => item.id !== movie.id);

  recent.unshift({
    id: movie.id,
    title: movie.title,
    poster: movie.poster
  });

  if (recent.length > RECENT_LIMIT) {
    recent = recent.slice(0, RECENT_LIMIT);
  }

  saveData("recent", recent);
  renderRecent();
}

function renderRecent() {
  recentList.replaceChildren();
  recentSection.hidden = recent.length === 0;

  recent.forEach(movie => {
    const fragment = recentTemplate.content.cloneNode(true);
    const item = fragment.querySelector(".recent-item");

    const poster = item.querySelector(".recent-poster");
    if (movie.poster) {
      poster.src = movie.poster;
      poster.alt = movie.title;
    } else {
      poster.hidden = true;
    }

    item.querySelector(".recent-title").textContent = movie.title;

    item.addEventListener("click", () => {
      openDetails(movie.id, true);
    });

    recentList.append(item);
  });
}

// events

searchInput.addEventListener("input", debounce(() => {
  loadMovies(1);
}, 400));

searchForm.addEventListener("submit", event => {
  event.preventDefault();
  loadMovies(1);
});

genreSelect.addEventListener("change", () => {
  loadMovies(1);
});

sortSelect.addEventListener("change", () => {
  renderMovies();
});

favoritesOnly.addEventListener("change", () => {
  loadMovies(1);
});

loadMoreBtn.addEventListener("click", () => {
  loadMovies(currentPage + 1);
});



init();
