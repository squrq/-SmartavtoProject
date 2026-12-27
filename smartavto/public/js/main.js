import { api } from './api.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const page = ({ '/catalog': 'catalog', '/cabinet': 'cabinet' })[location.pathname.replace(/\/$/, '')] || 'home';
document.body.dataset.page = page;
$$('[data-route]').forEach(link => {
  if (link.dataset.route === page) link.setAttribute('aria-current', 'page');
});
const state = { token: localStorage.getItem('smartavto-token'), user: null, carForRequest: null };
const MAX_OPEN_SUPPORT_CONVERSATIONS = 3;
let photoCredits = {};
let pendingRequest = null;
let requestedThread = new URLSearchParams(location.search).get('request');
let supportUnreadMessages = 0;
let requestUnreadMessages = 0;
let watchedSupport = { id: null, lastMessageId: 0, status: null, managerName: '' };
let selectedSupportRequestId = null;
let supportConversations = [];
let supportNewConversation = false;
let refreshingThreads = false;
let staffUnreadMessages = 0;
let staffKnownRequestIds = null;
const staffMessageIds = new Map();
const supportMessageIds = new Map();
const supportUnreadByRequest = new Map();
const supportConversationStates = new Map();
const requestMessageIds = new Map();
const requestUnreadById = new Map();
const requestConversationStates = new Map();
const labels = {
  fuel: { petrol: 'Бензин', diesel: 'Дизель', hybrid: 'Гибрид', electric: 'Электро' },
  transmission: { automatic: 'Автомат', manual: 'Механика' },
  drive_type: { fwd: 'Передний', rwd: 'Задний', awd: 'Полный AWD', '4wd': 'Полный 4WD' },
  condition: { new: 'Новый', used: 'С пробегом' },
  role: { user: 'Пользователь', operator: 'Оператор', admin: 'Администратор' },
  status: { new: 'Новая', in_progress: 'В работе', done: 'Завершена', rejected: 'Отклонена' },
  requestType: { purchase: 'Покупка автомобиля', consultation: 'Консультация', support: 'Поддержка' },
};

function callApi(path, options = {}) {
  return api(path, { ...options, token: options.token ?? state.token });
}

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function setTheme(theme, persist = false) {
  const selected = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = selected;
  if (persist) {
    try { localStorage.setItem('smartavto-theme', selected); } catch { /* theme still changes for this page */ }
  }
  const button = $('#theme-toggle');
  if (!button) return;
  const nextLabel = selected === 'dark' ? 'Светлая тема' : 'Тёмная тема';
  $('.theme-toggle__icon', button).textContent = selected === 'dark' ? '☼' : '☾';
  button.setAttribute('aria-label', `Включить ${nextLabel.toLowerCase()}`);
  button.title = `Включить ${nextLabel.toLowerCase()}`;
  button.setAttribute('aria-pressed', String(selected === 'light'));
}

function initializeTheme() {
  let selected = 'dark';
  try { selected = localStorage.getItem('smartavto-theme') === 'light' ? 'light' : 'dark'; } catch { /* dark is the default */ }
  setTheme(selected);
  $('#theme-toggle')?.addEventListener('click', () => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true);
  });
  window.addEventListener('storage', event => {
    if (event.key === 'smartavto-theme') setTheme(event.newValue === 'light' ? 'light' : 'dark');
  });
}

initializeTheme();

function paintAvatar(container, user) {
  container.replaceChildren();
  const initials = (user?.full_name || 'SmartAvto').trim().split(/\s+/).slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '').join('');
  container.textContent = initials;
  if (user?.avatar_url) {
    const image = node('img');
    image.alt = '';
    image.src = user.avatar_url;
    image.addEventListener('error', () => image.remove(), { once: true });
    container.append(image);
  }
}

function refreshAvatars() {
  const header = $('#header-account');
  header.classList.toggle('hidden', !state.user);
  if (!state.user) return;
  header.classList.add('avatar');
  paintAvatar(header, state.user);
  paintAvatar($('#dashboard-avatar'), state.user);
  paintAvatar($('#profile-avatar'), state.user);
  $('#profile-avatar').setAttribute('aria-label', `Аватар профиля: ${state.user.full_name}`);
  $('#avatar-remove').hidden = !state.user.avatar_url;
}

function formatPrice(value) {
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Number(value))} ₸`;
}

function formatNumber(value, digits = 1) {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(Number(value));
}

function setMessage(selector, message = '', success = false) {
  const el = $(selector);
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('is-success', Boolean(success));
}

function describeApiError(error) {
  if (error.code !== 'VALIDATION_ERROR' || !Array.isArray(error.details) || !error.details.length) {
    return error.message;
  }
  const fieldNames = { full_name: 'Имя', email: 'Email', phone: 'Телефон', password: 'Пароль' };
  return [...new Set(error.details.map(({ field, message }) =>
    `${fieldNames[field] || 'Данные'}: ${message}`))].join(' ');
}

function showToast(message, isError = false) {
  const toast = node('div', `toast${isError ? ' toast--error' : ''}`, message);
  $('#toast-region').append(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

function supportNotificationEnabled() {
  return localStorage.getItem('smartavto-notifications') === 'enabled'
    && 'Notification' in window && Notification.permission === 'granted';
}

function syncNotificationButton() {
  const enabled = supportNotificationEnabled();
  [$('#support-notifications'), $('#staff-notifications')].filter(Boolean).forEach(button => {
    button.textContent = enabled ? 'Уведомления включены' : 'Включить уведомления';
    button.setAttribute('aria-pressed', String(enabled));
  });
}

function isConversationVisible(requestId) {
  if (document.hidden || page !== 'cabinet' || requestId == null) return false;
  const supportList = $('#support-list');
  const supportTabOpen = $('.dashboard-tab[data-tab="support"]')?.classList.contains('is-active')
    && !$('#support-panel')?.classList.contains('hidden');
  if (supportTabOpen && String(supportList?.dataset.requestId) === String(requestId)) return true;
  return $$('.request-card .request-thread[data-request-id]').some(thread =>
    String(thread.dataset.requestId) === String(requestId)
      && !thread.classList.contains('hidden')
      && thread.getClientRects().length > 0);
}

function announce(title, message, requestId = null) {
  if (requestId != null && isConversationVisible(requestId)) return;
  if (document.hidden && supportNotificationEnabled()) {
    try { new Notification(title, { body: message, tag: 'smartavto-chat' }); } catch { /* browser notifications may be unavailable */ }
  } else if (!document.hidden) {
    showToast(message);
  }
}

function updateSupportUnread() {
  const tab = $('.dashboard-tab[data-tab="support"]');
  if (!tab) return;
  let badge = $('.dashboard-tab__badge', tab);
  if (!badge) {
    badge = node('span', 'dashboard-tab__badge');
    badge.setAttribute('aria-label', 'Новые сообщения');
    tab.append(badge);
  }
  badge.hidden = supportUnreadMessages < 1;
  badge.textContent = supportUnreadMessages > 9 ? '9+' : String(supportUnreadMessages);
}

function updateMyRequestsUnread() {
  requestUnreadMessages = [...requestUnreadById.values()].reduce((total, count) => total + count, 0);
  const tab = $('.dashboard-tab[data-tab="my-requests"]');
  if (!tab) return;
  let badge = $('.dashboard-tab__badge', tab);
  if (!badge) {
    badge = node('span', 'dashboard-tab__badge');
    badge.setAttribute('aria-label', 'Новые сообщения по заявкам');
    tab.append(badge);
  }
  badge.hidden = requestUnreadMessages < 1;
  badge.textContent = requestUnreadMessages > 9 ? '9+' : String(requestUnreadMessages);
}

function updateStaffUnread() {
  const tab = $('.dashboard-tab[data-tab="requests"]');
  if (!tab) return;
  let badge = $('.dashboard-tab__badge', tab);
  if (!badge) {
    badge = node('span', 'dashboard-tab__badge');
    badge.setAttribute('aria-label', 'Новые сообщения');
    tab.append(badge);
  }
  badge.hidden = staffUnreadMessages < 1;
  badge.textContent = staffUnreadMessages > 9 ? '9+' : String(staffUnreadMessages);
}

async function enableSupportNotifications() {
  if (!('Notification' in window)) {
    showToast('Этот браузер не поддерживает уведомления', true);
    return;
  }
  if (supportNotificationEnabled()) {
    localStorage.removeItem('smartavto-notifications');
    syncNotificationButton();
    showToast('Уведомления выключены');
    return;
  }
  const permission = Notification.permission === 'default'
    ? await Notification.requestPermission() : Notification.permission;
  if (permission === 'granted') {
    localStorage.setItem('smartavto-notifications', 'enabled');
    syncNotificationButton();
    showToast('Будем сообщать о новых ответах');
  } else {
    syncNotificationButton();
    showToast('Разрешите уведомления в настройках браузера', true);
  }
}

function setSignedIn(user, token) {
  state.user = user;
  if (token) state.token = token;
  if (state.token) localStorage.setItem('smartavto-token', state.token);
  $('#auth-open').classList.toggle('hidden', Boolean(user));
  $('#logout').classList.toggle('hidden', !user);
  $('#cabinet-guest').hidden = Boolean(user);
  $('#dashboard-dialog').hidden = !user;
  refreshAvatars();
  if (user && page === 'cabinet') openDashboard();
}

function clearSession() {
  state.user = null;
  state.token = null;
  localStorage.removeItem('smartavto-token');
  setSignedIn(null);
}

function addOptions(select, items, placeholder, selectedValue = '') {
  select.replaceChildren();
  if (placeholder !== null) {
    const first = node('option', '', placeholder);
    first.value = '';
    select.append(first);
  }
  for (const item of items) {
    const option = node('option', '', item.name);
    option.value = item.id;
    if (String(item.id) === String(selectedValue)) option.selected = true;
    select.append(option);
  }
}

async function loadReferences() {
  const [brands, bodies] = await Promise.all([callApi('/brands'), callApi('/body-types')]);
  addOptions($('#brand-filter'), brands, 'Все марки');
  addOptions($('#body-filter'), bodies, 'Любой кузов');
  addOptions($('#car-brand'), brands, 'Выберите марку');
  addOptions($('#car-body'), bodies, 'Выберите кузов');
}

function imageOrPlaceholder(url, className, alt, initials = 'SA') {
  if (!url) return node('div', 'car-card__image--placeholder', initials);
  const img = node('img', className);
  img.src = url;
  img.alt = alt;
  img.loading = 'lazy';
  img.addEventListener('error', () => {
    const fallback = node('div', 'car-card__image--placeholder', initials);
    img.replaceWith(fallback);
  }, { once: true });
  return img;
}

function photoCredit(url) {
  const credit = photoCredits[url];
  if (!credit) return null;
  const line = node('div', 'photo-credit');
  line.append(document.createTextNode('Фото модели · '));
  const source = node('a', '', credit.creator);
  source.href = credit.source;
  source.target = '_blank';
  source.rel = 'noopener';
  line.append(source, document.createTextNode(' · '));
  if (credit.licenseUrl) {
    const license = node('a', '', credit.license);
    license.href = credit.licenseUrl;
    license.target = '_blank';
    license.rel = 'noopener';
    line.append(license);
  } else {
    line.append(document.createTextNode(credit.license));
  }
  if (credit.changes) line.append(document.createTextNode(' · ' + credit.changes));
  return line;
}

function createCarCard(car) {
  const card = node('li', 'car-card');
  const imageWrap = node('div', 'car-card__image-wrap');
  imageWrap.append(imageOrPlaceholder(car.image, 'car-card__image', `${car.brand} ${car.model}`, car.brand?.slice(0, 2).toUpperCase() || 'SA'));
  const badge = node('span', `car-card__badge${car.condition === 'new' ? ' car-card__badge--new' : ''}`, labels.condition[car.condition] || 'Автомобиль');
  imageWrap.append(badge);

  const content = node('div', 'car-card__content');
  const top = node('div', 'car-card__top');
  top.append(node('h3', '', `${car.brand} ${car.model}`));
  top.append(node('span', 'car-card__year', String(car.year)));
  content.append(top);
  content.append(node('p', 'car-card__trim', car.trim || car.body_type || 'Автомобиль в наличии'));

  const facts = node('div', 'car-card__facts');
  for (const fact of [
    car.engine_volume ? `${formatNumber(car.engine_volume)} л` : null,
    car.horsepower ? `${car.horsepower} л.с.` : null,
    labels.transmission[car.transmission],
    car.condition === 'used' ? `${formatNumber(car.mileage || 0, 0)} км` : null,
  ].filter(Boolean).slice(0, 3)) facts.append(node('span', '', fact));
  content.append(facts);

  const bottom = node('div', 'car-card__bottom');
  const price = node('div', 'car-card__price', formatPrice(car.price));
  price.append(node('small', '', 'стоимость автомобиля'));
  const detailButton = node('button', 'button button--dark car-card__button', 'Подробнее ↗');
  detailButton.type = 'button';
  detailButton.addEventListener('click', () => openCarDetails(car.id));
  bottom.append(price, detailButton);
  content.append(bottom);
  const credit = photoCredit(car.image);
  if (credit) content.append(credit);
  card.append(imageWrap, content);
  return card;
}

async function loadCars() {
  const query = new URLSearchParams();
  for (const [key, value] of new FormData($('#filters'))) {
    if (String(value).trim()) query.set(key, String(value).trim());
  }
  const suffix = query.size ? `?${query}` : '';
  const status = $('#catalog-status');
  status.textContent = 'Подбираем автомобили…';
  try {
    const cars = await callApi(`/cars${suffix}`);
    const list = $('#cars');
    list.replaceChildren();
    $('#car-count').textContent = String(cars.length).padStart(2, '0');
    status.textContent = cars.length ? `Подходящих автомобилей: ${cars.length}` : 'По этим условиям автомобили не найдены';
    if (!cars.length) {
      list.append(node('li', 'empty-state', 'Попробуйте изменить параметры поиска или сбросить фильтры.'));
      return;
    }
    for (const car of cars) list.append(createCarCard(car));
    const sharedCarId = new URLSearchParams(location.search).get('car');
    if (sharedCarId && page === 'catalog' && /^\d+$/.test(sharedCarId)) {
      const url = new URL(location.href);
      url.searchParams.delete('car');
      history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      await openCarDetails(sharedCarId);
    }
  } catch (error) {
    status.textContent = error.message;
    $('#cars').replaceChildren();
  }
}

function fuelEfficiency(car) {
  if (car.fuel_consumption !== null && car.fuel_consumption !== undefined) return `${formatNumber(car.fuel_consumption)} л / 100 км`;
  if (car.range_km) return `${formatNumber(car.range_km, 0)} км на заряде`;
  return null;
}

function addSpec(list, name, value) {
  if (value === null || value === undefined || value === '') return;
  const row = node('div', 'car-specs__item');
  row.append(node('span', '', name), node('span', '', String(value)));
  list.append(row);
}

async function openCarDetails(id) {
  const container = $('#car-detail');
  container.replaceChildren(node('p', '', 'Загружаем характеристики…'));
  $('#car-dialog').showModal();
  try {
    const car = await callApi(`/cars/${id}`);
    container.replaceChildren();
    const layout = node('div', 'car-detail');
    const visual = node('div', 'car-detail__visual');
    const images = (car.images || []).map((image) => image.url);
    if (!images.length && car.image) images.push(car.image);
    const mainImage = imageOrPlaceholder(images[0], 'car-detail__main-image', `${car.brand} ${car.model}`, car.brand?.slice(0, 2).toUpperCase() || 'SA');
    if (mainImage.tagName === 'DIV') mainImage.className = 'car-detail__main-image';
    visual.append(mainImage);
    const credit = photoCredit(images[0]);
    if (credit) visual.append(credit);
    if (images.length > 1) {
      const thumbs = node('div', 'car-detail__thumbs');
      images.forEach((url, index) => {
        const button = node('button', `car-detail__thumb${index === 0 ? ' is-active' : ''}`);
        button.type = 'button';
        const img = node('img');
        img.src = url;
        img.alt = `Фото ${index + 1}: ${car.brand} ${car.model}`;
        img.loading = 'lazy';
        button.append(img);
        button.addEventListener('click', () => {
          mainImage.src = url;
          mainImage.alt = img.alt;
          const previousCredit = $('.photo-credit', visual);
          if (previousCredit) previousCredit.remove();
          const nextCredit = photoCredit(url);
          if (nextCredit) mainImage.after(nextCredit);
          $$('.car-detail__thumb', thumbs).forEach((item) => item.classList.remove('is-active'));
          button.classList.add('is-active');
        });
        thumbs.append(button);
      });
      visual.append(thumbs);
    }

    const content = node('div', 'car-detail__content');
    content.append(node('p', 'eyebrow', `${car.body_type || 'АВТОМОБИЛЬ'} · ${labels.condition[car.condition] || 'В НАЛИЧИИ'}`));
    const title = node('h2', '', `${car.brand} ${car.model}`);
    title.id = 'car-title';
    content.append(title);
    content.append(node('p', 'car-detail__subtitle', [car.trim, car.year].filter(Boolean).join(' · ')));
    content.append(node('p', 'car-detail__price', formatPrice(car.price)));
    if (car.description) content.append(node('p', 'car-detail__description', car.description));

    const specs = node('div', 'car-specs');
    const standardSpecs = [
      ['Год выпуска', car.year], ['Состояние', labels.condition[car.condition]], ['Кузов', car.body_type],
      ['Комплектация', car.trim], ['Двигатель', car.engine_volume ? `${formatNumber(car.engine_volume)} л` : null],
      ['Мощность', car.horsepower ? `${car.horsepower} л.с.` : null], ['Топливо', labels.fuel[car.fuel]],
      ['Коробка передач', labels.transmission[car.transmission]], ['Привод', labels.drive_type[car.drive_type]],
      ['Пробег', car.condition === 'used' ? `${formatNumber(car.mileage || 0, 0)} км` : null],
      ['Крутящий момент', car.torque_nm ? `${car.torque_nm} Н·м` : null], ['Расход / запас хода', fuelEfficiency(car)],
      ['Разгон 0–100 км/ч', car.acceleration_seconds ? `${formatNumber(car.acceleration_seconds)} сек.` : null],
      ['Максимальная скорость', car.top_speed_kmh ? `${car.top_speed_kmh} км/ч` : null],
      ['Дверей / мест', car.doors || car.seats ? `${car.doors || '—'} / ${car.seats || '—'}` : null],
      ['Цвет', car.color], ['Гарантия', car.warranty_months ? `${car.warranty_months} мес.` : null],
    ];
    standardSpecs.forEach(([name, value]) => addSpec(specs, name, value));
    (car.specifications || []).forEach((item) => addSpec(specs, item.name, item.value));
    content.append(specs);
    const requestButton = node('button', 'button button--accent', 'Обсудить автомобиль');
    requestButton.type = 'button';
    requestButton.addEventListener('click', () => openRequest('purchase', car, requestButton));
    const actions = node('div', 'car-detail__actions');
    actions.append(requestButton);
    content.append(actions);
    layout.append(visual, content);
    container.append(layout);
    $('#car-title').textContent = `${car.brand} ${car.model}`;
  } catch (error) {
    container.replaceChildren(node('p', 'form-message', error.message));
  }
}

function setAuthMode(mode) {
  const registering = mode === 'register';
  $('#auth-title').textContent = registering ? 'Создайте аккаунт' : 'Добро пожаловать';
  $('#full-name-field').classList.toggle('hidden', !registering);
  $('#phone-field').classList.toggle('hidden', !registering);
  $('#auth-name').required = registering;
  $('#auth-phone').required = registering;
  $('#auth-password').autocomplete = registering ? 'new-password' : 'current-password';
  $('#auth-password-help').classList.toggle('hidden', !registering);
  const identifier = $('#auth-email');
  identifier.name = registering ? 'email' : 'identifier';
  identifier.type = registering ? 'email' : 'text';
  identifier.autocomplete = registering ? 'email' : 'username';
  identifier.placeholder = registering ? 'name@example.com' : 'name@example.com или +7 700 000 00 00';
  $('label[for="auth-email"]').textContent = registering ? 'Email' : 'Email или телефон';
  $('#login-tab').classList.toggle('is-active', !registering);
  $('#login-tab').setAttribute('aria-selected', String(!registering));
  $('#register-tab').classList.toggle('is-active', registering);
  $('#register-tab').setAttribute('aria-selected', String(registering));
  $('#auth-form').dataset.mode = mode;
  setMessage('#auth-message');
}

function openRequest(type = 'consultation', car = null, trigger = null) {
  if (car && !state.user) {
    pendingRequest = { type, car };
    openAuth();
    showToast('Войдите, чтобы отправить автомобиль менеджеру в чат.');
    return;
  }
  if (car && state.user) {
    createPurchaseRequest(car, trigger);
    return;
  }
  state.carForRequest = car;
  const isPurchase = type === 'purchase';
  $('#request-title').textContent = isPurchase ? 'Обсудить автомобиль' : car ? 'Вопрос об автомобиле' : 'Записаться на консультацию';
  $('#request-context').textContent = car
    ? `${car.brand} ${car.model} · ${formatPrice(car.price)}. ${isPurchase ? 'Вопрос появится в переписке с менеджером; оплату на сайте оформлять не нужно.' : 'Выбранный автомобиль будет приложен к переписке с менеджером.'}`
    : 'Оставьте контакты — специалист перезвонит и ответит на ваши вопросы.';
  $('#request-name').value = state.user?.full_name || '';
  $('#request-phone').value = state.user?.phone || '';
  $('#request-email').value = state.user?.email || '';
  $('#request-message').value = '';
  $('#request-form').dataset.type = type;
  $('#request-message-status').textContent = '';
  $('#request-dialog').showModal();
}

async function startConsultation(event) {
  if (!state.user) {
    location.assign('/cabinet?tab=my-requests');
    return;
  }
  const trigger = event?.currentTarget;
  if (trigger?.disabled) return;
  const phone = String(state.user.phone || '').trim();
  if (phone.replace(/\D/g, '').length < 10) {
    showToast('Добавьте номер телефона в профиле, чтобы записаться на консультацию.', true);
    location.assign('/cabinet?tab=profile');
    return;
  }
  if (trigger) {
    trigger.disabled = true;
    trigger.dataset.previousLabel = trigger.textContent;
    trigger.textContent = 'Создаём консультацию…';
  }
  try {
    const currentRequests = await callApi('/requests/mine');
    const existing = currentRequests.find(request => request.type === 'consultation'
      && !request.car_id && ['new', 'in_progress'].includes(request.status));
    if (existing) {
      location.assign(`/cabinet?tab=my-requests&request=${existing.id}`);
      return;
    }
    const request = await callApi('/requests', {
      method: 'POST',
      body: {
        name: state.user.full_name,
        phone,
        email: state.user.email || undefined,
        type: 'consultation',
        message: 'Прошу связаться со мной для консультации по выбору автомобиля.',
      },
    });
    location.assign(`/cabinet?tab=my-requests&request=${request.id}`);
  } catch (error) {
    if (error.requestId) {
      location.assign(`/cabinet?tab=my-requests&request=${error.requestId}`);
    } else {
      showToast(error.message || 'Не удалось создать консультацию.', true);
    }
  } finally {
    if (trigger?.isConnected) {
      trigger.disabled = false;
      trigger.textContent = trigger.dataset.previousLabel || 'Новая консультация';
      delete trigger.dataset.previousLabel;
    }
  }
}

async function createPurchaseRequest(car, trigger) {
  if (trigger?.disabled) return;
  const phone = String(state.user?.phone || '').trim();
  if (phone.replace(/\D/g, '').length < 10) {
    showToast('Добавьте номер телефона в профиле, чтобы отправить заявку на покупку.', true);
    location.assign('/cabinet?tab=profile');
    return;
  }
  if (trigger) {
    trigger.disabled = true;
    trigger.textContent = 'Создаём заявку…';
  }
  try {
    const currentRequests = await callApi('/requests/mine');
    const existing = currentRequests.find(request => request.type === 'purchase'
      && request.car_id && ['new', 'in_progress'].includes(request.status));
    if (existing) {
      showToast(`У вас уже есть открытая заявка №${existing.id}. Открыл её.`);
      location.assign(`/cabinet?tab=my-requests&request=${existing.id}`);
      return;
    }
    const request = await callApi('/requests', {
      method: 'POST',
      body: {
        name: state.user.full_name,
        phone,
        email: state.user.email || undefined,
        type: 'purchase',
        car_id: car.id,
        message: `Интересуют условия покупки автомобиля ${car.brand} ${car.model}. Прошу связаться со мной.`,
      },
    });
    showToast('Заявка на автомобиль создана. Машина приложена к заявке.');
    location.assign(`/cabinet?tab=my-requests&request=${request.id}`);
  } catch (error) {
    if (error.requestId) {
      showToast(`У вас уже есть открытая заявка №${error.requestId}. Открыл её.`);
      location.assign(`/cabinet?tab=my-requests&request=${error.requestId}`);
    } else {
      showToast(error.message || 'Не удалось создать заявку на автомобиль.', true);
    }
  } finally {
    if (trigger?.isConnected) {
      trigger.disabled = false;
      trigger.textContent = 'Обсудить автомобиль';
    }
  }
}

function openDashboard(tab = new URLSearchParams(location.search).get('tab') || 'profile') {
  if (!state.user) return;
  const isStaff = ['admin', 'operator'].includes(state.user.role);
  if (!['profile', 'my-requests', 'support', ...(isStaff ? ['requests'] : []), ...(state.user.role === 'admin' ? ['cars', 'users'] : [])].includes(tab)) tab = 'profile';
  $('#dashboard-title').textContent = isStaff ? 'Рабочий кабинет' : 'Личный кабинет';
  $('#dashboard-user').textContent = `${state.user.full_name} · ${state.user.email}`;
  $('#dashboard-role').textContent = labels.role[state.user.role];
  const tabInfo = [{ id: 'profile', title: 'Профиль' }, { id: 'my-requests', title: 'Покупки и заявки' }, { id: 'support', title: 'Поддержка' }];
  if (isStaff) tabInfo.push({ id: 'requests', title: 'Очередь и чаты' });
  if (state.user.role === 'admin') tabInfo.push({ id: 'cars', title: 'Автомобили' }, { id: 'users', title: 'Пользователи' });
  const tabs = $('#dashboard-tabs');
  $('#staff-notifications').hidden = !isStaff;
  tabs.replaceChildren();
  tabInfo.forEach(({ id, title }) => {
    const button = node('button', `dashboard-tab${id === tab ? ' is-active' : ''}`, title);
    button.type = 'button';
    button.role = 'tab';
    button.setAttribute('aria-selected', String(id === tab));
    button.dataset.tab = id;
    if (id === 'support') {
      const badge = node('span', 'dashboard-tab__badge');
      badge.setAttribute('aria-label', 'Новые сообщения');
      badge.hidden = supportUnreadMessages < 1;
      badge.textContent = supportUnreadMessages > 9 ? '9+' : String(supportUnreadMessages);
      button.append(badge);
    }
    if (id === 'my-requests') {
      const badge = node('span', 'dashboard-tab__badge');
      badge.setAttribute('aria-label', 'Новые сообщения по заявкам');
      badge.hidden = requestUnreadMessages < 1;
      badge.textContent = requestUnreadMessages > 9 ? '9+' : String(requestUnreadMessages);
      button.append(badge);
    }
    if (id === 'requests') {
      const badge = node('span', 'dashboard-tab__badge');
      badge.setAttribute('aria-label', 'Новые сообщения');
      badge.hidden = staffUnreadMessages < 1;
      badge.textContent = staffUnreadMessages > 9 ? '9+' : String(staffUnreadMessages);
      button.append(badge);
    }
    button.addEventListener('click', () => switchDashboardTab(id));
    tabs.append(button);
  });
  $('#profile-panel').classList.toggle('hidden', tab !== 'profile');
  $('#my-requests-panel').classList.toggle('hidden', tab !== 'my-requests');
  $('#support-panel').classList.toggle('hidden', tab !== 'support');
  $('#requests-panel').classList.toggle('hidden', tab !== 'requests');
  $('#cars-panel').classList.toggle('hidden', tab !== 'cars');
  $('#users-panel').classList.toggle('hidden', tab !== 'users');
  if (tab === 'profile') loadProfile();
  if (tab === 'my-requests') loadMyRequests();
  if (tab === 'support') {
    supportNewConversation = new URLSearchParams(location.search).get('new') === '1';
    if (supportNewConversation) selectedSupportRequestId = null;
    loadSupport();
  }
  if (tab === 'requests') { staffUnreadMessages = 0; updateStaffUnread(); loadRequests(); }
  if (tab === 'cars') loadAdminCars();
}

function switchDashboardTab(tab) {
  $$('.dashboard-tab').forEach((button) => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  });
  $('#profile-panel').classList.toggle('hidden', tab !== 'profile');
  $('#my-requests-panel').classList.toggle('hidden', tab !== 'my-requests');
  $('#support-panel').classList.toggle('hidden', tab !== 'support');
  $('#requests-panel').classList.toggle('hidden', tab !== 'requests');
  $('#cars-panel').classList.toggle('hidden', tab !== 'cars');
  $('#users-panel').classList.toggle('hidden', tab !== 'users');
  if (tab === 'profile') loadProfile();
  if (tab === 'my-requests') loadMyRequests();
  if (tab === 'support') loadSupport();
  if (tab === 'requests') { staffUnreadMessages = 0; updateStaffUnread(); loadRequests(); }
  if (tab === 'cars') loadAdminCars();
}

function statusSelect(request) {
  const select = node('select');
  select.setAttribute('aria-label', `Статус обращения №${request.id}`);
  for (const [value, title] of Object.entries(labels.status)) {
    const option = node('option', '', title);
    option.value = value;
    option.selected = request.status === value;
    select.append(option);
  }
  select.addEventListener('change', async () => {
    select.disabled = true;
    try {
      await callApi(`/requests/${request.id}/status`, { method: 'PATCH', body: { status: select.value } });
      showToast(`Статус обращения №${request.id} обновлён`);
      await loadRequests();
    } catch (error) {
      showToast(error.message, true);
      select.value = request.status;
      select.disabled = false;
    }
  });
  return select;
}

function createRequestCard(request, canManage = false) {
  const card = node('article', `request-card${canManage ? '' : ' request-card--owner'}`);
  const primary = node('div', 'request-card__primary');
  primary.append(node('strong', '', canManage ? request.name : 'Моя заявка'), node('span', '', `${labels.requestType[request.type] || 'Обращение'}${request.car ? ` · ${request.car}` : ''}`));
  if (request.manager_name) primary.append(node('span', 'request-card__manager', `Ответственный: ${request.manager_name}`));
  if (request.message) primary.append(node('span', 'request-card__description', request.message));
  if (request.car_snapshot?.price) {
    primary.append(node('span', 'request-card__manager', `Цена при заявке: ${formatPrice(request.car_snapshot.price)}`));
  }

  let contact = null;
  if (canManage) {
    contact = node('div', 'request-card__contact');
    const tel = node('a', '', request.phone);
    tel.href = `tel:${request.phone.replace(/[^+\d]/g, '')}`;
    contact.append(tel);
    if (request.email) {
      const mail = node('a', '', request.email);
      mail.href = `mailto:${request.email}`;
      contact.append(mail);
    }
  }

  const controls = node('div', 'request-card__controls');
  const isStaff = ['admin', 'operator'].includes(state.user?.role);
  const assignedToMe = Number(request.assigned_operator_id) === Number(state.user?.id);
  const canManageThis = state.user?.role === 'admin' || assignedToMe;
  if (canManage && canManageThis) controls.append(statusSelect(request));
  else controls.append(node('span', 'request-status-label', labels.status[request.status] || 'Новая'));
  if (canManage && request.assigned_operator_id && !assignedToMe && state.user?.role === 'operator') {
    controls.append(node('span', 'request-card__manager', `Оператор: ${request.manager_name || 'назначен'}`));
  }
  if (canManage && !request.assigned_operator_id && isStaff && !['done', 'rejected'].includes(request.status)) {
    const accept = node('button', 'button button--accent request-accept', 'Принять заявку');
    accept.type = 'button';
    accept.addEventListener('click', async () => {
      accept.disabled = true;
      try {
        await callApi(`/requests/${request.id}/assign`, { method: 'POST' });
        showToast(`Заявка №${request.id} принята`);
        await loadRequests();
      } catch (error) {
        showToast(error.message, true);
        accept.disabled = false;
      }
    });
    controls.append(accept);
  }
  const dateValue = new Date(request.created_at);
  const dateLabel = Number.isNaN(dateValue.getTime()) ? '' : new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(dateValue);
  controls.append(node('span', 'request-card__date', `№${request.id}${dateLabel ? ` · ${dateLabel}` : ''}`));
  const conversationButton = node('button', 'button button--quiet request-thread-toggle', 'Переписка');
  conversationButton.type = 'button';
  const thread = node('div', 'request-thread hidden');
  conversationButton.addEventListener('click', async () => {
    const opening = thread.classList.contains('hidden');
    thread.classList.toggle('hidden', !opening);
    conversationButton.textContent = opening ? 'Скрыть переписку' : 'Переписка';
    if (opening && !thread.dataset.loaded) await loadRequestThread(request, thread);
  });
  controls.append(conversationButton);
  card.append(primary);
  if (contact) card.append(contact);
  card.append(controls);
  if (!canManage && !request.manager_name && request.type !== 'purchase') {
    card.append(node('p', 'request-card__stage', 'Оператор ещё не принял обращение. Ответ появится здесь.'));
  }
  if (request.type === 'purchase') {
    const stages = {
      new: 'Заявка передана менеджеру. Ожидайте ответа в переписке.',
      in_progress: 'Менеджер уточняет условия и согласует дальнейшие шаги.',
      done: 'Работа по заявке завершена.',
      rejected: 'Заявка закрыта без покупки.',
    };
    card.append(node('p', 'request-card__stage', stages[request.status] || ''));
  }
  card.append(thread);
  return card;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function createVehicleShare(request) {
  if (!request.car) return null;
  const vehicle = node(request.car_id ? 'a' : 'div', 'request-vehicle-share');
  if (request.car_id) {
    vehicle.href = `/catalog?car=${encodeURIComponent(request.car_id)}`;
    vehicle.setAttribute('aria-label', `Открыть автомобиль ${request.car} в каталоге`);
  }
  if (request.car_image) {
    const image = node('img');
    image.src = request.car_image;
    image.alt = '';
    image.loading = 'lazy';
    vehicle.append(image);
  }
  const details = node('span');
  details.append(node('small', '', 'Автомобиль в заявке'), node('strong', '', request.car));
  vehicle.append(details);
  return vehicle;
}

function renderThreadMessages(messages) {
  const list = node('div', 'request-thread__messages');
  if (!messages.length) list.append(node('p', 'panel-message', 'Сообщений пока нет.'));
  for (const message of messages) {
    const own = Number(message.sender_user_id) === Number(state.user?.id);
    const item = node('article', `request-thread__message${own ? ' is-own' : ''}`);
    const sender = own ? 'Вы' : message.sender_name || 'SmartAvto';
    const role = own ? '' : labels.role[message.sender_role] || '';
    const identity = node('div', 'thread-identity');
    const avatar = node('span', 'avatar avatar--small');
    paintAvatar(avatar, { full_name: sender, avatar_url: message.sender_avatar });
    identity.append(avatar, node('strong', '', `${sender}${role ? ` · ${role}` : ''}`));
    const metadata = node('div', 'request-thread__message-meta');
    metadata.append(node('time', '', formatDate(message.created_at)));
    if (own) {
      const receipt = node('span', `request-thread__receipt${message.read_at ? ' is-read' : ''}`, message.read_at ? '✓✓' : '✓');
      receipt.setAttribute('aria-label', message.read_at ? 'Прочитано' : 'Отправлено');
      receipt.title = message.read_at ? 'Прочитано' : 'Отправлено';
      metadata.append(receipt);
    }
    item.append(identity, node('p', '', message.message), metadata);
    list.append(item);
  }
  return list;
}

async function loadRequestThread(request, container) {
  container.dataset.requestId = request.id;
  container.replaceChildren(node('p', 'panel-message', 'Загружаем переписку…'));
  try {
    const messages = await callApi(`/requests/${request.id}/messages`);
    if (isConversationVisible(request.id)) {
      await callApi(`/requests/${request.id}/read`, { method: 'POST' });
      requestUnreadById.delete(String(request.id));
      updateMyRequestsUnread();
    }
    container.replaceChildren();
    container.dataset.status = request.status;
    container.dataset.managerName = request.manager_name || '';
    container.dataset.lastMessageId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
    if (request.manager_name) {
      container.append(node('p', 'request-thread__assigned', `Ваш оператор: ${request.manager_name}`));
    } else if (!request.assigned_operator_id && state.user?.role === 'user') {
      container.append(node('p', 'request-thread__assigned', 'Оператор ещё не принял обращение. Вы можете оставить сообщение.'));
    }
    const vehicle = createVehicleShare(request);
    if (vehicle) container.append(vehicle);
    container.append(renderThreadMessages(messages));
    container.dataset.requestId = request.id;
    if (['done', 'rejected'].includes(request.status)) {
      container.append(node('p', 'panel-message', 'Переписка закрыта.'));
      container.dataset.loaded = 'true';
      return;
    }
    if (state.user?.role === 'operator' && Number(request.assigned_operator_id) !== Number(state.user.id)) {
      const assignedText = request.assigned_operator_id
        ? `Обращение уже принял оператор ${request.manager_name || ''}. Переписка доступна для просмотра.`
        : 'Примите обращение в очереди, чтобы отвечать клиенту.';
      container.append(node('p', 'panel-message', assignedText));
      container.dataset.loaded = 'true';
      return;
    }
    const form = node('form', 'request-thread__form');
    const textarea = node('textarea');
    textarea.name = 'message';
    textarea.rows = 2;
    textarea.maxLength = 2000;
    textarea.required = true;
    textarea.placeholder = 'Напишите сообщение…';
    const submit = node('button', 'button button--accent', 'Отправить');
    submit.type = 'submit';
    form.append(textarea, submit);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      submit.disabled = true;
      try {
        await callApi(`/requests/${request.id}/messages`, { method: 'POST', body: { message: textarea.value.trim() } });
        await loadRequestThread(request, container);
      } catch (error) {
        showToast(error.message, true);
        submit.disabled = false;
      }
    });
    container.append(form);
    container.dataset.loaded = 'true';
  } catch (error) {
    container.replaceChildren(node('p', 'form-message', error.message));
    container.dataset.loaded = '';
  }
}

async function loadRequests() {
  const filter = $('#request-status-filter').value;
  const status = $('#requests-status');
  status.textContent = 'Загружаем обращения…';
  try {
    const all = await callApi(`/requests${filter ? `?status=${encodeURIComponent(filter)}` : ''}`);
    if (!filter) staffKnownRequestIds = new Set(all.map(request => String(request.id)));
    const type = $('#request-type-filter').value;
    const requests = type ? all.filter(request => request.type === type) : all;
    const list = $('#request-list');
    list.replaceChildren();
    status.textContent = requests.length ? `Обращений: ${requests.length}` : 'Пока обращений нет';
    for (const request of requests) list.append(createRequestCard(request, true));
  } catch (error) {
    status.textContent = error.message;
  }
}

async function loadMyRequests() {
  const status = $('#my-requests-status');
  status.textContent = 'Загружаем обращения…';
  try {
    const requests = (await callApi('/requests/mine')).filter(request => request.type !== 'support');
    const list = $('#my-request-list');
    list.replaceChildren();
    status.textContent = requests.length ? `Покупок и консультаций: ${requests.length}` : 'Пока нет заявок на автомобиль или консультаций. Выберите машину в каталоге или начните консультацию.';
    for (const request of requests) {
      const card = createRequestCard(request);
      list.append(card);
      if (String(request.id) === requestedThread) {
        requestedThread = null;
        $('.request-thread-toggle', card).click();
      }
    }
  } catch (error) {
    status.textContent = error.message;
  }
}

function supportConversationTitle(request) {
  if (request.type === 'support') {
    const firstMessage = String(request.conversation_preview || request.message || '').replace(/\s+/g, ' ').trim();
    if (firstMessage) return firstMessage.length > 38 ? `${firstMessage.slice(0, 37).trimEnd()}…` : firstMessage;
  }
  return ({
    support: 'Обращение в поддержку',
    consultation: 'Консультация',
    purchase: 'Покупка автомобиля',
  })[request.type] || 'Обращение';
}

function updateSupportNewButton(requests) {
  const button = $('#support-new-chat');
  const note = $('#support-limit-note');
  if (!button || !note) return;
  const openSupportCount = requests.filter(request => request.type === 'support'
    && ['new', 'in_progress'].includes(request.status)).length;
  const limitReached = openSupportCount >= MAX_OPEN_SUPPORT_CONVERSATIONS;
  button.disabled = limitReached;
  button.textContent = limitReached ? `Открыто обращений: ${openSupportCount} из ${MAX_OPEN_SUPPORT_CONVERSATIONS}` : '+ Новое обращение';
  if (limitReached) button.setAttribute('aria-describedby', 'support-limit-note');
  else button.removeAttribute('aria-describedby');
  note.textContent = limitReached
    ? 'Лимит достигнут. Когда оператор закроет одно обращение, вы сможете создать новое.'
    : `Можно держать открытыми до ${MAX_OPEN_SUPPORT_CONVERSATIONS} обращений. Когда оператор закроет одно, освободится место.`;
}

function updateSupportUnreadTotal() {
  supportUnreadMessages = [...supportUnreadByRequest.values()].reduce((total, count) => total + count, 0);
  updateSupportUnread();
}

function renderSupportConversations(requests, selectedId = selectedSupportRequestId) {
  const count = $('#support-conversation-count');
  const openList = $('#support-open-list');
  const historyList = $('#support-history-list');
  if (!openList || !historyList || !count) return;
  const openRequests = requests.filter(request => ['new', 'in_progress'].includes(request.status));
  const history = requests.filter(request => !['new', 'in_progress'].includes(request.status));
  count.textContent = String(openRequests.length);
  $('#support-history-count').textContent = String(history.length);
  updateSupportNewButton(requests);
  [
    { list: openList, requests: openRequests, empty: 'Открытых обращений пока нет.' },
    { list: historyList, requests: history, empty: 'Завершённых обращений пока нет.' },
  ].forEach(({ list, requests: groupRequests, empty }) => {
    list.replaceChildren();
    if (!groupRequests.length) {
      list.append(node('p', 'support-chat__empty-list', empty));
      return;
    }
    for (const request of groupRequests) {
      const title = supportConversationTitle(request);
      const button = node('button', `support-chat__conversation${String(request.id) === String(selectedId) ? ' is-active' : ''}`);
      button.type = 'button';
      button.dataset.requestId = request.id;
      button.setAttribute('aria-pressed', String(String(request.id) === String(selectedId)));
      const unread = supportUnreadByRequest.get(String(request.id)) || 0;
      const context = request.manager_name ? `Оператор: ${request.manager_name}` : 'Команда SmartAvto';
      button.append(
        node('strong', '', `${title} · №${request.id}`),
        node('span', '', context),
        node('small', '', unread ? `${unread} новых` : (labels.status[request.status] || 'Открыто')),
      );
      button.addEventListener('click', () => {
        supportNewConversation = false;
        selectedSupportRequestId = String(request.id);
        loadSupport();
      });
      list.append(button);
    }
  });
}

async function loadSupport(preferredId = selectedSupportRequestId) {
  const list = $('#support-list');
  list.replaceChildren(node('p', 'panel-message', 'Загружаем переписку…'));
  try {
    const requests = await callApi('/requests/mine');
    const conversations = requests.filter(request => request.type === 'support');
    if (supportNewConversation
      && conversations.filter(request => ['new', 'in_progress'].includes(request.status)).length >= MAX_OPEN_SUPPORT_CONVERSATIONS) {
      supportNewConversation = false;
      showToast('У вас уже 3 открытых обращения в поддержку. Новое можно начать после закрытия одного из них.', true);
    }
    supportConversations = conversations;
    if (!supportNewConversation) {
      const preferred = conversations.find(request => String(request.id) === String(preferredId));
      const fallback = conversations.find(request => ['new', 'in_progress'].includes(request.status)) || conversations[0];
      selectedSupportRequestId = preferred ? String(preferred.id) : (fallback ? String(fallback.id) : null);
    }
    renderSupportConversations(conversations, selectedSupportRequestId);
    const request = conversations.find(item => String(item.id) === String(selectedSupportRequestId));
    if (!request) {
      selectedSupportRequestId = null;
      list.dataset.requestId = '';
      list.dataset.requestStatus = '';
      list.dataset.status = '';
      list.dataset.lastMessageId = '0';
      list.replaceChildren(node('p', 'support-chat__empty', supportNewConversation
        ? 'Напишите первое сообщение, чтобы начать новое обращение.'
        : 'Выберите открытый чат или напишите ниже, чтобы начать обращение.'));
      $('#support-operator').textContent = 'Команда SmartAvto';
      $('#support-chat-status').textContent = supportNewConversation
        ? 'Новое обращение в поддержку'
        : 'Обычно отвечаем в течение рабочего дня';
      $('#support-message').disabled = false;
      $('#support-message').placeholder = 'Напишите сообщение…';
      $('#support-form button[type="submit"]').disabled = false;
      if (supportNewConversation) $('#support-message').focus();
      watchedSupport = { id: null, lastMessageId: 0, status: null, managerName: '' };
      return;
    }
    list.dataset.requestId = request.id;
    const messages = await callApi(`/requests/${request.id}/messages`);
    if (isConversationVisible(request.id)) {
      await callApi(`/requests/${request.id}/read`, { method: 'POST' });
    }
    list.dataset.requestStatus = request.status;
    list.dataset.status = request.status;
    list.dataset.managerName = request.manager_name || '';
    const isClosed = ['done', 'rejected'].includes(request.status);
    $('#support-message').disabled = isClosed;
    $('#support-message').placeholder = isClosed ? 'Обращение завершено' : 'Напишите сообщение…';
    $('#support-form button[type="submit"]').disabled = isClosed;
    const lastMessageId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
    supportMessageIds.set(String(request.id), lastMessageId);
    supportConversationStates.set(String(request.id), { status: request.status, managerName: request.manager_name || '' });
    supportUnreadByRequest.delete(String(request.id));
    updateSupportUnreadTotal();
    renderSupportConversations(conversations, selectedSupportRequestId);
    list.dataset.lastMessageId = lastMessageId;
    watchedSupport = { id: request.id, lastMessageId, status: request.status, managerName: request.manager_name || '' };
    list.replaceChildren();
    const vehicle = createVehicleShare(request);
    if (vehicle) list.append(vehicle);
    list.append(renderThreadMessages(messages));
    $('#support-operator').textContent = request.manager_name || 'Команда SmartAvto';
    $('#support-chat-status').textContent = `${supportConversationTitle(request)} · ${labels.status[request.status] || 'Открыто'}`;
    list.scrollTop = list.scrollHeight;
  } catch (error) {
    list.replaceChildren(node('p', 'form-message', error.message));
    $('#support-chat-status').textContent = 'Не удалось загрузить переписку';
  }
}

async function refreshOpenThreads() {
  if (!state.user || page !== 'cabinet' || refreshingThreads) return;
  refreshingThreads = true;
  try {
    const isStaff = ['admin', 'operator'].includes(state.user.role);
    let requests;
    try {
      requests = await callApi(isStaff ? '/requests' : '/requests/mine');
    } catch {
      return;
    }
    const requestsById = new Map(requests.map(request => [String(request.id), request]));
    const openThreads = $$('.request-card .request-thread[data-request-id]:not(.hidden)');
    for (const thread of openThreads) {
      if (!thread.getClientRects().length || thread.dataset.refreshing) continue;
      thread.dataset.refreshing = 'true';
      try {
        const requestId = thread.dataset.requestId;
        const request = requestsById.get(String(requestId));
        const messages = await callApi(`/requests/${requestId}/messages`);
        const visible = isConversationVisible(requestId);
        if (visible) {
          await callApi(`/requests/${requestId}/read`, { method: 'POST' });
          requestUnreadById.delete(String(requestId));
          updateMyRequestsUnread();
        }
        $('.request-thread__messages', thread)?.replaceWith(renderThreadMessages(messages));
        const lastMessageId = Number(thread.dataset.lastMessageId || 0);
        const incoming = messages.filter(message => Number(message.id) > lastMessageId
          && Number(message.sender_user_id) !== Number(state.user.id));
        if (incoming.length) {
          const latest = incoming[incoming.length - 1];
          if (isStaff && !isConversationVisible(requestId)) {
            staffUnreadMessages += incoming.length;
            updateStaffUnread();
          }
          announce(latest.sender_name || 'Новое сообщение', latest.message, requestId);
        }
        thread.dataset.lastMessageId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), lastMessageId);
        if (request && thread.dataset.status && thread.dataset.status !== request.status) {
          announce('Статус заявки изменён', labels.status[request.status] || request.status, requestId);
        }
        if (request) {
          thread.dataset.status = request.status;
          thread.dataset.managerName = request.manager_name || '';
          const statusLabel = $('.request-status-label', thread.closest('.request-card'));
          if (statusLabel) statusLabel.textContent = labels.status[request.status] || 'Новая';
          const assigned = $('.request-thread__assigned', thread);
          if (assigned && request.manager_name) assigned.textContent = `Ваш оператор: ${request.manager_name}`;
          const closed = ['done', 'rejected'].includes(request.status);
          if (closed && $('.request-thread__form', thread)) {
            $('.request-thread__form', thread).remove();
            thread.append(node('p', 'panel-message', 'Переписка закрыта.'));
          }
        }
      } catch {
      } finally {
        delete thread.dataset.refreshing;
      }
    }

    if (isStaff) {
      if (staffKnownRequestIds === null) staffKnownRequestIds = new Set(requests.map(request => String(request.id)));
      else {
        requests.forEach(request => {
          if (!staffKnownRequestIds.has(String(request.id))) {
            announce('Новая заявка', `${request.name} · ${labels.requestType[request.type] || 'Обращение'}`);
          }
        });
        staffKnownRequestIds = new Set(requests.map(request => String(request.id)));
      }
    }

    let ownedRequests = requests;
    if (isStaff) {
      try { ownedRequests = await callApi('/requests/mine'); } catch { ownedRequests = []; }
    }
    const supportHistory = ownedRequests.filter(request => request.type === 'support');
    const activeConversations = supportHistory.filter(request => ['new', 'in_progress'].includes(request.status));
    const customerRequests = ownedRequests.filter(request => request.type !== 'support');
    const activeCustomerRequests = customerRequests.filter(request => ['new', 'in_progress'].includes(request.status));
    supportConversations = supportHistory;
    const activeIds = new Set(activeConversations.map(request => String(request.id)));
    for (const id of supportUnreadByRequest.keys()) {
      if (!activeIds.has(id)) supportUnreadByRequest.delete(id);
    }
    for (const id of supportMessageIds.keys()) {
      if (!activeIds.has(id)) supportMessageIds.delete(id);
    }
    for (const id of supportConversationStates.keys()) {
      if (!activeIds.has(id)) supportConversationStates.delete(id);
    }
    updateSupportUnreadTotal();
    const previousConversation = supportHistory.find(request => String(request.id) === String(watchedSupport.id));
    if (previousConversation && !['done', 'rejected'].includes(watchedSupport.status)
      && ['done', 'rejected'].includes(previousConversation.status)) {
      announce('Обращение завершено', `Чат №${previousConversation.id} перемещён в историю обращений.`, previousConversation.id);
      watchedSupport.status = previousConversation.status;
    }
    if (!supportNewConversation && !supportHistory.some(request => String(request.id) === String(selectedSupportRequestId))) {
      const fallback = activeConversations[0] || supportHistory[0];
      selectedSupportRequestId = fallback ? String(fallback.id) : null;
    }
    renderSupportConversations(supportHistory, selectedSupportRequestId);
    const supportList = $('#support-list');
    const supportTabOpen = $('.dashboard-tab[data-tab="support"]')?.classList.contains('is-active')
      && !$('#support-panel')?.classList.contains('hidden');
    for (const conversation of activeConversations) {
      try {
        const requestId = String(conversation.id);
        const messages = await callApi(`/requests/${requestId}/messages`);
        const visible = isConversationVisible(requestId);
        if (visible) {
          await callApi(`/requests/${requestId}/read`, { method: 'POST' });
        }
        const latestId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
        const knownId = supportMessageIds.get(requestId);
        if (knownId === undefined) {
          supportMessageIds.set(requestId, latestId);
        } else {
          const incoming = messages.filter(message => Number(message.id) > knownId
            && Number(message.sender_user_id) !== Number(state.user.id));
          if (incoming.length && !visible) {
            const latest = incoming[incoming.length - 1];
            supportUnreadByRequest.set(requestId, (supportUnreadByRequest.get(requestId) || 0) + incoming.length);
            updateSupportUnreadTotal();
            announce(latest.sender_name || 'Новое сообщение', latest.message, requestId);
          }
          supportMessageIds.set(requestId, Math.max(latestId, knownId));
        }
        const priorState = supportConversationStates.get(requestId);
        if (priorState) {
          if (priorState.status !== conversation.status) {
            announce('Статус обращения', labels.status[conversation.status] || conversation.status, requestId);
          }
          if (priorState.managerName !== (conversation.manager_name || '') && conversation.manager_name) {
            announce('Оператор подключился', conversation.manager_name, requestId);
          }
        }
        supportConversationStates.set(requestId, { status: conversation.status, managerName: conversation.manager_name || '' });
        if (String(watchedSupport.id) === requestId) {
          watchedSupport = { id: conversation.id, lastMessageId: latestId, status: conversation.status, managerName: conversation.manager_name || '' };
        }
        if (String(supportList.dataset.requestId) === requestId) {
          if (visible) supportUnreadByRequest.delete(requestId);
          const wasNearBottom = supportList.scrollHeight - supportList.scrollTop - supportList.clientHeight < 48;
          $('.request-thread__messages', supportList)?.replaceWith(renderThreadMessages(messages));
          supportList.dataset.lastMessageId = latestId;
          supportList.dataset.requestStatus = conversation.status;
          supportList.dataset.status = conversation.status;
          supportList.dataset.managerName = conversation.manager_name || '';
          $('#support-operator').textContent = conversation.manager_name || 'Команда SmartAvto';
          $('#support-chat-status').textContent = `${supportConversationTitle(conversation)} · ${labels.status[conversation.status] || 'Открыто'}`;
          if (wasNearBottom) supportList.scrollTop = supportList.scrollHeight;
        }
      } catch {
      }
    }
    updateSupportUnreadTotal();
    renderSupportConversations(supportHistory, selectedSupportRequestId);
    const selectedSupport = supportHistory.find(request => String(request.id) === String(selectedSupportRequestId));
    if (selectedSupport && supportTabOpen && !supportNewConversation
      && (String(supportList.dataset.requestId) !== String(selectedSupport.id)
        || supportList.dataset.status !== selectedSupport.status)) {
      await loadSupport(selectedSupport.id);
    } else if (!selectedSupport && !supportNewConversation && supportTabOpen) {
      supportList.dataset.requestId = '';
      supportList.dataset.requestStatus = '';
      supportList.dataset.status = '';
      supportList.dataset.lastMessageId = '0';
      supportList.replaceChildren(node('p', 'support-chat__empty', 'Пока нет обращений. Напишите ниже, чтобы начать разговор с поддержкой.'));
      $('#support-operator').textContent = 'Команда SmartAvto';
      $('#support-chat-status').textContent = 'Обычно отвечаем в течение рабочего дня';
      watchedSupport = { id: null, lastMessageId: 0, status: null, managerName: '' };
    }

    if (!isStaff) {
      const customerIds = new Set(customerRequests.map(request => String(request.id)));
      const activeCustomerIds = new Set(activeCustomerRequests.map(request => String(request.id)));
      for (const id of requestUnreadById.keys()) {
        if (!activeCustomerIds.has(id)) requestUnreadById.delete(id);
      }
      for (const id of requestMessageIds.keys()) {
        if (!activeCustomerIds.has(id)) requestMessageIds.delete(id);
      }
      for (const id of requestConversationStates.keys()) {
        if (!customerIds.has(id)) requestConversationStates.delete(id);
      }
      for (const request of customerRequests) {
        const requestId = String(request.id);
        const previous = requestConversationStates.get(requestId);
        if (previous && previous.status !== request.status) {
          announce(`Статус заявки №${request.id}`, labels.status[request.status] || request.status, requestId);
        }
        requestConversationStates.set(requestId, { status: request.status });
      }
      updateMyRequestsUnread();
      for (const request of activeCustomerRequests) {
        try {
          const requestId = String(request.id);
          const messages = await callApi(`/requests/${requestId}/messages`);
          const visible = isConversationVisible(requestId);
          if (visible) await callApi(`/requests/${requestId}/read`, { method: 'POST' });
          const latestId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
          const knownId = requestMessageIds.get(requestId);
          if (knownId === undefined) {
            requestMessageIds.set(requestId, latestId);
          } else {
            const incoming = messages.filter(message => Number(message.id) > knownId
              && Number(message.sender_user_id) !== Number(state.user.id));
            if (incoming.length && !visible) {
              const latest = incoming[incoming.length - 1];
              requestUnreadById.set(requestId, (requestUnreadById.get(requestId) || 0) + incoming.length);
              updateMyRequestsUnread();
              announce(`Новое сообщение по заявке №${request.id}`, latest.message, requestId);
            }
            if (visible) requestUnreadById.delete(requestId);
            requestMessageIds.set(requestId, Math.max(knownId, latestId));
            updateMyRequestsUnread();
          }
        } catch {
        }
      }
    }

    if (!isStaff) return;
    const monitored = requests.filter(request => request.type !== 'support'
      && ['new', 'in_progress'].includes(request.status)
      && (state.user.role === 'admin' || Number(request.assigned_operator_id) === Number(state.user.id)));
    for (const request of monitored) {
      try {
        const messages = await callApi(`/requests/${request.id}/messages`);
        const latestId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
        const knownId = staffMessageIds.get(String(request.id));
        if (knownId === undefined) staffMessageIds.set(String(request.id), latestId);
        else {
          const incoming = messages.filter(message => Number(message.id) > knownId
            && Number(message.sender_user_id) !== Number(state.user.id));
          if (incoming.length) {
            const latest = incoming[incoming.length - 1];
            if (!isConversationVisible(request.id)) {
              staffUnreadMessages += incoming.length;
              updateStaffUnread();
            }
            announce(latest.sender_name || 'Новое сообщение', latest.message, request.id);
          }
          staffMessageIds.set(String(request.id), Math.max(knownId, latestId));
        }
      } catch {
      }
    }
  } finally {
    refreshingThreads = false;
  }
}

window.setInterval(refreshOpenThreads, 5000);
window.addEventListener('focus', refreshOpenThreads);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshOpenThreads();
});

function loadProfile() {
  if (!state.user) return;
  $('#profile-name').value = state.user.full_name || '';
  $('#profile-email').value = state.user.email || '';
  $('#profile-phone').value = state.user.phone || '';
  refreshAvatars();
  setMessage('#profile-message');
}

async function loadAdminCars() {
  $('#cars-status').textContent = 'Загружаем каталог…';
  try {
    const cars = await callApi('/cars?sort=newest');
    const list = $('#admin-car-list');
    list.replaceChildren();
    $('#cars-status').textContent = `Автомобилей: ${cars.length}`;
    for (const car of cars) {
      const row = node('div', 'admin-car-row');
      const title = node('div');
      title.append(node('strong', '', `${car.brand} ${car.model}`), node('span', '', `${car.year} · ${formatPrice(car.price)}`));
      const edit = node('button', 'button button--quiet', 'Изменить');
      edit.type = 'button';
      edit.addEventListener('click', () => editCar(car.id));
      const remove = node('button', 'button button--danger', 'Удалить');
      remove.type = 'button';
      remove.addEventListener('click', async () => {
        if (!window.confirm(`Удалить ${car.brand} ${car.model} из каталога?`)) return;
        remove.disabled = true;
        try {
          await callApi(`/cars/${car.id}`, { method: 'DELETE' });
          showToast('Автомобиль удалён из каталога');
          await Promise.all([loadAdminCars(), loadCars()]);
        } catch (error) {
          showToast(error.message, true);
          remove.disabled = false;
        }
      });
      row.append(title, edit, remove);
      list.append(row);
    }
  } catch (error) {
    $('#cars-status').textContent = error.message;
  }
}

function addSpecRow(name = '', value = '') {
  const row = node('div', 'spec-row');
  const nameInput = node('input');
  nameInput.placeholder = 'Название характеристики';
  nameInput.maxLength = 80;
  nameInput.value = name;
  nameInput.setAttribute('aria-label', 'Название дополнительной характеристики');
  const valueInput = node('input');
  valueInput.placeholder = 'Значение';
  valueInput.maxLength = 255;
  valueInput.value = value;
  valueInput.setAttribute('aria-label', 'Значение дополнительной характеристики');
  const remove = node('button', '', '×');
  remove.type = 'button';
  remove.setAttribute('aria-label', 'Удалить характеристику');
  remove.addEventListener('click', () => row.remove());
  row.append(nameInput, valueInput, remove);
  $('#spec-editor').append(row);
}

let carPhotos = [];

function renderCarPhotos() {
  const list = $('#car-photo-list');
  list.replaceChildren();
  carPhotos.forEach((photo, index) => {
    const item = node('div', 'photo-item');
    const image = node('img');
    image.src = photo.url || photo.preview;
    image.alt = `Фотография ${index + 1}`;
    const controls = node('div', 'photo-item__controls');
    if (index > 0) {
      const primary = node('button', '', 'Сделать основной');
      primary.type = 'button';
      primary.addEventListener('click', () => {
        carPhotos.splice(index, 1);
        carPhotos.unshift(photo);
        renderCarPhotos();
      });
      controls.append(primary);
    }
    const remove = node('button', '', 'Удалить');
    remove.type = 'button';
    remove.addEventListener('click', () => { carPhotos.splice(index, 1); renderCarPhotos(); });
    controls.append(remove);
    item.append(image, controls);
    list.append(item);
  });
}

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ file, preview: reader.result });
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

async function uploadCarPhotos() {
  const pending = carPhotos.filter(photo => photo.file);
  if (pending.length) {
    const data = new FormData();
    pending.forEach(photo => data.append('photos', photo.file));
    const response = await fetch('/api/car-photos', {
      method: 'POST',
      headers: { Authorization: `Bearer ${state.token}` },
      body: data,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(result?.message || `Не удалось загрузить фотографии (HTTP ${response.status})`);
      error.status = response.status;
      error.code = result?.code;
      error.details = result?.errors;
      throw error;
    }
    pending.forEach((photo, index) => { photo.url = result.urls[index]; delete photo.file; delete photo.preview; });
  }
  return carPhotos.map(photo => photo.url);
}

function openCarEditor(car = null) {
  const form = $('#car-form');
  form.reset();
  carPhotos = (car?.images || []).map(image => ({ url: image.url }));
  renderCarPhotos();
  $('#car-form-message').textContent = '';
  $('#spec-editor').replaceChildren();
  const fields = ['id', 'brand_id', 'model', 'body_type_id', 'year', 'price', 'condition', 'trim', 'color', 'fuel', 'transmission', 'engine_volume', 'horsepower', 'torque_nm', 'fuel_consumption', 'range_km', 'acceleration_seconds', 'top_speed_kmh', 'drive_type', 'mileage', 'doors', 'seats', 'warranty_months', 'description'];
  fields.forEach((key) => {
    const input = form.elements.namedItem(key);
    if (input && car && car[key] !== null && car[key] !== undefined) input.value = car[key];
  });
  if (car) {
    $('#car-editor-title').textContent = `Изменить ${car.brand} ${car.model}`;
    (car.specifications || []).forEach((spec) => addSpecRow(spec.name, spec.value));
  } else {
    $('#car-editor-title').textContent = 'Добавить автомобиль';
    $('#car-year').value = new Date().getFullYear();
    $('#car-condition').value = 'new';
    $('#car-mileage').value = '0';
  }
  if (!$('#spec-editor').children.length) addSpecRow();
  $('#car-editor-dialog').showModal();
}

async function editCar(id) {
  try {
    const car = await callApi(`/cars/${id}`);
    openCarEditor(car);
  } catch (error) {
    showToast(error.message, true);
  }
}

function optionalNumber(formData, name) {
  const value = formData.get(name);
  if (value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function carFormBody() {
  const form = $('#car-form');
  const data = new FormData(form);
  const specifications = [];
  for (const row of $$('.spec-row', $('#spec-editor'))) {
    const [nameInput, valueInput] = row.querySelectorAll('input');
    const name = nameInput.value.trim();
    const value = valueInput.value.trim();
    if (name || value) {
      if (!name || !value) throw new Error('Заполните название и значение каждой дополнительной характеристики.');
      specifications.push({ name, value });
    }
  }
  if (specifications.length > 15) throw new Error('Можно добавить не более 15 дополнительных характеристик.');
  const images = carPhotos.filter(photo => photo.url).map(photo => photo.url);
  return {
    brand_id: Number(data.get('brand_id')),
    body_type_id: Number(data.get('body_type_id')),
    model: String(data.get('model') || '').trim(),
    year: Number(data.get('year')),
    price: Number(data.get('price')),
    condition: data.get('condition'),
    trim: String(data.get('trim') || '').trim() || null,
    color: String(data.get('color') || '').trim() || null,
    fuel: data.get('fuel'),
    transmission: data.get('transmission'),
    engine_volume: optionalNumber(data, 'engine_volume'),
    horsepower: optionalNumber(data, 'horsepower'),
    torque_nm: optionalNumber(data, 'torque_nm'),
    fuel_consumption: optionalNumber(data, 'fuel_consumption'),
    range_km: optionalNumber(data, 'range_km'),
    acceleration_seconds: optionalNumber(data, 'acceleration_seconds'),
    top_speed_kmh: optionalNumber(data, 'top_speed_kmh'),
    drive_type: String(data.get('drive_type') || '') || null,
    mileage: optionalNumber(data, 'mileage') ?? 0,
    doors: optionalNumber(data, 'doors'),
    seats: optionalNumber(data, 'seats'),
    warranty_months: optionalNumber(data, 'warranty_months'),
    description: String(data.get('description') || '').trim() || null,
    images,
    specifications,
  };
}

async function submitCar(event) {
  event.preventDefault();
  const form = $('#car-form');
  const id = form.elements.namedItem('id').value;
  const button = $('button[type="submit"]', form);
  const message = $('#car-form-message');
  let step = 'Проверка данных';
  button.disabled = true;
  message.textContent = '';
  try {
    const body = carFormBody();
    step = 'Загрузка фотографий';
    body.images = await uploadCarPhotos();
    step = 'Сохранение карточки';
    await callApi(id ? `/cars/${id}` : '/cars', { method: id ? 'PUT' : 'POST', body });
    $('#car-editor-dialog').close();
    showToast(id ? 'Карточка автомобиля обновлена' : 'Автомобиль добавлен в каталог');
    await Promise.all([loadAdminCars(), loadCars()]);
  } catch (error) {
    const details = error.details?.map(item => item.message).filter(Boolean).join(' ');
    const responseCode = error.status
      ? ` (HTTP ${error.status}${error.code ? `, ${error.code}` : ''})`
      : '';
    message.textContent = `${step}: ${details || error.message}${responseCode}`;
  } finally {
    button.disabled = false;
  }
}

async function findUser(event) {
  event.preventDefault();
  const status = $('#user-lookup-status');
  const result = $('#user-result');
  const detail = $('#user-detail');
  result.classList.add('hidden');
  detail.classList.add('hidden');
  status.textContent = 'Ищем пользователя…';
  const phone = $('#user-phone').value.trim();
  try {
    const data = await callApi(`/admin/users?phone=${encodeURIComponent(phone)}`);
    const users = data.users || [];
    if (!users.length) {
      status.textContent = 'Пользователей с таким фрагментом номера не найдено.';
      return;
    }
    status.textContent = users.length === 50
      ? 'Показаны первые 50 совпадений. Уточните номер, чтобы сократить список.'
      : `Найдено аккаунтов: ${users.length}`;
    result.replaceChildren();
    users.forEach((user) => {
      const row = node('article', 'user-result-row');
      const identity = node('div', 'user-result__identity');
      const avatar = node('div', 'avatar avatar--user-result');
      avatar.setAttribute('aria-hidden', 'true');
      paintAvatar(avatar, user);
      const details = node('div', 'user-result__details');
      details.append(
        node('strong', '', user.full_name),
        node('span', '', `${user.phone || 'Телефон не указан'} · ${user.email}`),
        node('span', '', `${labels.role[user.role] || user.role}${user.is_blocked ? ' · Заблокирован' : ''} · заявок: ${user.requests_count}`),
      );
      identity.append(avatar, details);
      const open = node('button', 'button button--accent', 'Открыть аккаунт');
      open.type = 'button';
      open.addEventListener('click', () => loadAdminUser(user.id));
      row.append(identity, open);
      result.append(row);
    });
    result.classList.remove('hidden');
  } catch (error) {
    status.textContent = error.message;
  }
}

async function loadAdminUser(id) {
  const detail = $('#user-detail');
  detail.classList.remove('hidden');
  detail.replaceChildren(node('p', 'panel-message', 'Загружаем аккаунт…'));
  try {
    const { user } = await callApi(`/admin/users/${id}`);
    detail.replaceChildren();

    const heading = node('div', 'user-detail__heading');
    const identity = node('div', 'user-detail__identity');
    const avatar = node('div', 'avatar avatar--user-detail');
    avatar.setAttribute('aria-hidden', 'true');
    paintAvatar(avatar, user);
    const summary = node('div');
    summary.append(node('h4', '', user.full_name), node('p', '', `${user.phone || 'Телефон не указан'} · ${user.email}`));
    identity.append(avatar, summary);
    heading.append(identity, node('span', `user-state${user.is_blocked ? ' is-blocked' : ''}`, user.is_blocked ? 'Заблокирован' : 'Активен'));
    detail.append(heading);

    const meta = node('div', 'user-detail__meta');
    const created = new Date(user.created_at);
    const createdText = Number.isNaN(created.getTime()) ? '—'
      : new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(created);
    meta.append(node('p', '', `ID: ${user.id}`), node('p', '', `Зарегистрирован: ${createdText}`));
    if (user.is_blocked && user.block_reason) meta.append(node('p', '', `Причина блокировки: ${user.block_reason}`));
    detail.append(meta);

    const editForm = node('form', 'user-edit-form');
    const nameField = node('label', 'field');
    nameField.append(node('span', '', 'Имя'), Object.assign(node('input'), { name: 'full_name', required: true, minLength: 2, maxLength: 100, value: user.full_name }));
    const emailField = node('label', 'field');
    emailField.append(node('span', '', 'Email'), Object.assign(node('input'), { name: 'email', type: 'email', required: true, maxLength: 120, value: user.email }));
    const phoneField = node('label', 'field');
    phoneField.append(node('span', '', 'Телефон'), Object.assign(node('input'), { name: 'phone', type: 'tel', required: true, maxLength: 25, value: user.phone || '' }));
    const saveProfile = node('button', 'button button--dark', 'Сохранить данные');
    saveProfile.type = 'submit';
    editForm.append(nameField, emailField, phoneField, saveProfile);
    editForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      saveProfile.disabled = true;
      try {
        const form = new FormData(editForm);
        await callApi(`/admin/users/${user.id}/profile`, {
          method: 'PATCH',
          body: { full_name: form.get('full_name'), email: form.get('email'), phone: form.get('phone') },
        });
        showToast('Данные аккаунта сохранены');
        await loadAdminUser(user.id);
      } catch (error) {
        showToast(error.message, true);
      } finally {
        saveProfile.disabled = false;
      }
    });
    detail.append(editForm);

    const actions = node('div', 'user-detail__actions');
    const roleSelect = node('select');
    roleSelect.setAttribute('aria-label', 'Роль пользователя');
    for (const [value, label] of Object.entries(labels.role)) {
      const option = node('option', '', label);
      option.value = value;
      option.selected = user.role === value;
      roleSelect.append(option);
    }
    const saveRole = node('button', 'button button--accent', 'Сохранить роль');
    saveRole.type = 'button';
    saveRole.addEventListener('click', async () => {
      saveRole.disabled = true;
      try {
        await callApi(`/admin/users/${user.id}/role`, { method: 'PATCH', body: { role: roleSelect.value } });
        showToast(`Роль изменена: ${labels.role[roleSelect.value]}`);
        await loadAdminUser(user.id);
      } catch (error) {
        showToast(error.message, true);
      } finally {
        saveRole.disabled = false;
      }
    });
    const blockReason = node('input');
    blockReason.type = 'text';
    blockReason.maxLength = 255;
    blockReason.placeholder = 'Причина блокировки (необязательно)';
    blockReason.setAttribute('aria-label', 'Причина блокировки');
    const block = node('button', `button${user.is_blocked ? ' button--dark' : ' button--danger'}`, user.is_blocked ? 'Разблокировать' : 'Заблокировать');
    block.type = 'button';
    block.disabled = Number(user.id) === Number(state.user?.id);
    block.title = block.disabled ? 'Нельзя заблокировать свой аккаунт' : '';
    block.addEventListener('click', async () => {
      const nextBlocked = !user.is_blocked;
      if (nextBlocked && !window.confirm(`Заблокировать аккаунт ${user.full_name}?`)) return;
      block.disabled = true;
      try {
        await callApi(`/admin/users/${user.id}/block`, {
          method: 'PATCH',
          body: { is_blocked: nextBlocked, reason: nextBlocked ? blockReason.value.trim() : '' },
        });
        showToast(nextBlocked ? 'Аккаунт заблокирован' : 'Аккаунт разблокирован');
        await loadAdminUser(user.id);
      } catch (error) {
        showToast(error.message, true);
      } finally {
        block.disabled = false;
      }
    });
    actions.append(roleSelect, saveRole, blockReason, block);
    detail.append(actions);

    detail.append(node('h4', 'user-detail__section-title', `Заявки и обращения (${user.requests?.length || 0})`));
    const requests = node('div', 'user-detail__requests');
    (user.requests || []).forEach((request) => {
      const row = node('article', 'user-request-row');
      row.append(node('strong', '', `№${request.id} · ${labels.requestType[request.type] || request.type} · ${labels.status[request.status] || request.status}`));
      const date = new Date(request.created_at);
      if (!Number.isNaN(date.getTime())) row.append(node('time', '', new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' }).format(date)));
      if (request.message) row.append(node('p', '', request.message));
      requests.append(row);
    });
    if (!(user.requests || []).length) requests.append(node('p', 'user-detail__empty', 'У пользователя пока нет заявок и обращений.'));
    detail.append(requests);
  } catch (error) {
    detail.replaceChildren(node('p', 'panel-message', error.message));
  }
}

$('#filters').addEventListener('submit', (event) => {
  event.preventDefault();
  loadCars();
});
$('#filters-reset').addEventListener('click', () => {
  $('#filters').reset();
  loadCars();
});
function openAuth(mode = 'login') {
  $('#auth-form').reset();
  setAuthMode(mode);
  $('#auth-dialog').showModal();
}
$('#auth-open').addEventListener('click', () => openAuth());
$('#cabinet-signin').addEventListener('click', () => openAuth());
$('#cabinet-register').addEventListener('click', () => openAuth('register'));
$$('[data-auth-mode]').forEach((button) => button.addEventListener('click', () => setAuthMode(button.dataset.authMode)));
$('#auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const mode = form.dataset.mode;
  const body = Object.fromEntries(new FormData(form));
  const submit = $('button[type="submit"]', form);
  submit.disabled = true;
  setMessage('#auth-message');
  try {
    const data = await callApi(`/auth/${mode === 'register' ? 'register' : 'login'}`, { method: 'POST', body });
    setSignedIn(data.user, data.token);
    $('#auth-dialog').close();
    form.reset();
    if (pendingRequest) {
      const { type, car } = pendingRequest;
      pendingRequest = null;
      openRequest(type, car);
      return;
    }
    if (page !== 'cabinet') {
      location.assign('/cabinet');
      return;
    }
    showToast(`Здравствуйте, ${data.user.full_name}!`);
  } catch (error) {
    setMessage('#auth-message', describeApiError(error));
  } finally {
    submit.disabled = false;
  }
});

$('#logout').addEventListener('click', () => {
  pendingRequest = null;
  clearSession();
  showToast('Вы вышли из личного кабинета');
});
$('#auth-dialog').addEventListener('close', () => {
  if (!state.user) pendingRequest = null;
});

let avatarCropBitmap = null;
let avatarCropZoom = 1;
let avatarCropX = 0;
let avatarCropY = 0;
let avatarCropDrag = null;
const AVATAR_CROP_SIZE = 512;
const avatarCropCanvas = $('#avatar-crop-canvas');

function drawAvatarCrop() {
  if (!avatarCropBitmap) return;
  const context = avatarCropCanvas.getContext('2d');
  const baseScale = Math.max(
    AVATAR_CROP_SIZE / avatarCropBitmap.width,
    AVATAR_CROP_SIZE / avatarCropBitmap.height,
  );
  const scale = baseScale * avatarCropZoom;
  const width = avatarCropBitmap.width * scale;
  const height = avatarCropBitmap.height * scale;
  const maxX = Math.max(0, (width - AVATAR_CROP_SIZE) / 2);
  const maxY = Math.max(0, (height - AVATAR_CROP_SIZE) / 2);
  avatarCropX = Math.max(-maxX, Math.min(maxX, avatarCropX));
  avatarCropY = Math.max(-maxY, Math.min(maxY, avatarCropY));
  context.clearRect(0, 0, AVATAR_CROP_SIZE, AVATAR_CROP_SIZE);
  context.fillStyle = '#21171d';
  context.fillRect(0, 0, AVATAR_CROP_SIZE, AVATAR_CROP_SIZE);
  context.drawImage(
    avatarCropBitmap,
    (AVATAR_CROP_SIZE - width) / 2 + avatarCropX,
    (AVATAR_CROP_SIZE - height) / 2 + avatarCropY,
    width,
    height,
  );
}

function releaseAvatarCropBitmap() {
  avatarCropBitmap?.close?.();
  avatarCropBitmap = null;
  avatarCropDrag = null;
}

function loadAvatarBitmap(file) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не удалось открыть это изображение.')); };
    image.src = url;
  });
}

function avatarCropToFile() {
  return new Promise((resolve, reject) => {
    avatarCropCanvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Не удалось подготовить фото. Попробуйте другое изображение.'));
        return;
      }
      resolve(new File([blob], 'smartavto-avatar.jpg', { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.9);
  });
}

async function uploadAvatar(file) {
  const status = $('#avatar-status');
  const chooseButton = $('#avatar-choose');
  const removeButton = $('#avatar-remove');
  const data = new FormData();
  data.append('avatar', file);
  chooseButton.disabled = true;
  removeButton.disabled = true;
  status.textContent = 'Загружаем фото…';
  status.classList.remove('is-success', 'is-error');
  try {
    const response = await fetch('/api/auth/me/avatar', {
      method: 'POST', headers: { Authorization: `Bearer ${state.token}` }, body: data,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.message || 'Не удалось загрузить фото');
    state.user = result.user;
    refreshAvatars();
    status.textContent = 'Фото профиля обновлено.';
    status.classList.add('is-success');
  } catch (error) {
    status.textContent = error.message;
    status.classList.add('is-error');
  } finally {
    chooseButton.disabled = false;
    removeButton.disabled = !state.user?.avatar_url;
  }
}

$('#avatar-file').addEventListener('change', async event => {
  const file = event.currentTarget.files[0];
  event.currentTarget.value = '';
  if (!file) return;
  const status = $('#avatar-status');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    status.textContent = 'Выберите JPEG, PNG или WebP размером до 5 МБ.';
    status.classList.remove('is-success');
    status.classList.add('is-error');
    return;
  }
  status.textContent = '';
  status.classList.remove('is-success', 'is-error');
  try {
    releaseAvatarCropBitmap();
    avatarCropBitmap = await loadAvatarBitmap(file);
    avatarCropZoom = 1;
    avatarCropX = 0;
    avatarCropY = 0;
    $('#avatar-crop-zoom').value = '1';
    $('#avatar-crop-status').textContent = '';
    drawAvatarCrop();
    $('#avatar-crop-dialog').showModal();
    $('#avatar-crop-zoom').focus();
  } catch (error) {
    status.textContent = error.message || 'Не удалось открыть это изображение.';
    status.classList.remove('is-success');
    status.classList.add('is-error');
  }
});
$('#avatar-choose').addEventListener('click', () => $('#avatar-file').click());
$('#avatar-crop-zoom').addEventListener('input', event => {
  avatarCropZoom = Number(event.currentTarget.value);
  drawAvatarCrop();
});
$('#avatar-crop-reset').addEventListener('click', () => {
  avatarCropZoom = 1;
  avatarCropX = 0;
  avatarCropY = 0;
  $('#avatar-crop-zoom').value = '1';
  $('#avatar-crop-status').textContent = '';
  drawAvatarCrop();
});
avatarCropCanvas.addEventListener('pointerdown', event => {
  if (!avatarCropBitmap) return;
  avatarCropDrag = {
    pointerId: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
    x: avatarCropX,
    y: avatarCropY,
  };
  avatarCropCanvas.setPointerCapture(event.pointerId);
  event.preventDefault();
});
avatarCropCanvas.addEventListener('pointermove', event => {
  if (!avatarCropDrag || avatarCropDrag.pointerId !== event.pointerId) return;
  const ratio = avatarCropCanvas.width / avatarCropCanvas.getBoundingClientRect().width;
  avatarCropX = avatarCropDrag.x + (event.clientX - avatarCropDrag.clientX) * ratio;
  avatarCropY = avatarCropDrag.y + (event.clientY - avatarCropDrag.clientY) * ratio;
  drawAvatarCrop();
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
  avatarCropCanvas.addEventListener(type, () => { avatarCropDrag = null; });
});
avatarCropCanvas.addEventListener('keydown', event => {
  const movement = event.shiftKey ? 28 : 8;
  const directions = { ArrowLeft: [-movement, 0], ArrowRight: [movement, 0], ArrowUp: [0, -movement], ArrowDown: [0, movement] };
  const delta = directions[event.key];
  if (!delta) return;
  event.preventDefault();
  avatarCropX += delta[0];
  avatarCropY += delta[1];
  drawAvatarCrop();
});
$('#avatar-crop-dialog').addEventListener('close', () => {
  releaseAvatarCropBitmap();
  $('#avatar-crop-status').textContent = '';
});
$('#avatar-crop-save').addEventListener('click', async event => {
  const button = event.currentTarget;
  const cropStatus = $('#avatar-crop-status');
  const closeButtons = $$('[data-close]', $('#avatar-crop-dialog'));
  button.disabled = true;
  closeButtons.forEach(closeButton => { closeButton.disabled = true; });
  cropStatus.textContent = 'Подготавливаем фото…';
  try {
    const file = await avatarCropToFile();
    $('#avatar-crop-dialog').close();
    await uploadAvatar(file);
  } catch (error) {
    cropStatus.textContent = error.message || 'Не удалось подготовить фото.';
  } finally {
    button.disabled = false;
    closeButtons.forEach(closeButton => { closeButton.disabled = false; });
  }
});
$('#avatar-remove').addEventListener('click', async () => {
  const button = $('#avatar-remove');
  const status = $('#avatar-status');
  button.disabled = true;
  $('#avatar-choose').disabled = true;
  status.textContent = 'Удаляем фото…';
  status.classList.remove('is-success', 'is-error');
  try {
    const result = await callApi('/auth/me/avatar', { method: 'DELETE' });
    state.user = result.user;
    refreshAvatars();
    status.textContent = 'Фото профиля удалено.';
    status.classList.add('is-success');
  } catch (error) {
    status.textContent = error.message;
    status.classList.add('is-error');
  } finally {
    button.disabled = !state.user?.avatar_url;
    $('#avatar-choose').disabled = false;
  }
});
$('#support-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const message = $('#support-message').value.trim();
  if (!message) return;
  const button = $('button[type="submit"]', form);
  button.disabled = true;
  setMessage('#support-status');
  try {
    let requestId = selectedSupportRequestId;
    if (requestId && !supportNewConversation) {
      const selected = supportConversations.find(request => String(request.id) === String(requestId));
      if (!selected || ['done', 'rejected'].includes(selected.status)) {
        throw new Error('Завершённое обращение доступно только для просмотра. Начните новое обращение.');
      }
      await callApi(`/requests/${requestId}/messages`, { method: 'POST', body: { message } });
    } else {
      const created = await callApi('/requests/support', {
        method: 'POST', body: { message, new_conversation: true },
      });
      requestId = created.id;
    }
    form.reset();
    supportNewConversation = false;
    selectedSupportRequestId = String(requestId || '') || null;
    await loadSupport(selectedSupportRequestId);
    showToast('Сообщение отправлено в поддержку');
  } catch (error) {
    setMessage('#support-status', error.message);
  } finally {
    const selected = supportConversations.find(request => String(request.id) === String(selectedSupportRequestId));
    button.disabled = Boolean(selected && ['done', 'rejected'].includes(selected.status) && !supportNewConversation);
  }
});
$('#support-new-chat').addEventListener('click', () => {
  supportNewConversation = true;
  selectedSupportRequestId = null;
  renderSupportConversations(supportConversations, null);
  const list = $('#support-list');
  list.dataset.requestId = '';
  list.dataset.requestStatus = '';
  list.dataset.status = '';
  list.dataset.lastMessageId = '0';
  list.replaceChildren(node('p', 'support-chat__empty', 'Напишите первое сообщение, чтобы начать новое обращение.'));
  $('#support-operator').textContent = 'Команда SmartAvto';
  $('#support-chat-status').textContent = 'Новое обращение в поддержку';
  $('#support-message').disabled = false;
  $('#support-message').placeholder = 'Напишите сообщение…';
  $('#support-form button[type="submit"]').disabled = false;
  $('#support-message').focus();
});
$('#support-notifications').addEventListener('click', enableSupportNotifications);
$('#staff-notifications').addEventListener('click', enableSupportNotifications);
$('#request-status-filter').addEventListener('change', loadRequests);
$('#request-type-filter').addEventListener('change', loadRequests);
$('#queue-refresh').addEventListener('click', loadRequests);
$('#profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('button[type="submit"]', event.currentTarget);
  button.disabled = true;
  setMessage('#profile-message');
  try {
    const body = Object.fromEntries(new FormData(event.currentTarget));
    const result = await callApi('/auth/me', { method: 'PATCH', body });
    state.user = result.user;
    $('#dashboard-user').textContent = `${state.user.full_name} · ${state.user.email}`;
    showToast('Данные профиля сохранены');
    loadProfile();
  } catch (error) {
    setMessage('#profile-message', error.message);
  } finally {
    button.disabled = false;
  }
});
$('#car-create').addEventListener('click', () => openCarEditor());
$('#car-form').addEventListener('submit', submitCar);
$('#car-photos').addEventListener('change', async event => {
  const files = [...event.currentTarget.files];
  event.currentTarget.value = '';
  const message = $('#car-form-message');
  message.textContent = '';
  if (carPhotos.length + files.length > 8 || files.some(file => file.size > 5 * 1024 * 1024
    || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
    message.textContent = 'Выберите до 8 фотографий JPEG, PNG или WebP размером до 5 МБ каждая.';
    return;
  }
  try {
    const photos = await Promise.all(files.map(readPhoto));
    carPhotos.push(...photos);
    renderCarPhotos();
  } catch (error) {
    message.textContent = error.message;
  }
});
$('#add-spec').addEventListener('click', () => addSpecRow());
$('#user-lookup').addEventListener('submit', findUser);
$$('[data-consultation]').forEach((button) => button.addEventListener('click', startConsultation));
$('#request-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const body = {
    name: String(data.get('name')).trim(),
    phone: String(data.get('phone')).trim(),
    email: String(data.get('email') || '').trim() || undefined,
    message: String(data.get('message') || '').trim() || undefined,
    type: form.dataset.type || 'consultation',
    car_id: state.carForRequest?.id || undefined,
  };
  const button = $('button[type="submit"]', form);
  button.disabled = true;
  setMessage('#request-message-status');
  try {
    const created = await callApi('/requests', { method: 'POST', body });
    $('#request-dialog').close();
    form.reset();
    state.carForRequest = null;
    showToast('Запрос отправлен. Специалист свяжется с вами.');
    if (state.user) {
      location.assign(`/cabinet?tab=my-requests&request=${created.id}`);
    } else if (body.type === 'purchase') {
      location.assign('/cabinet');
    } else {
      showToast('Войдите в кабинет, чтобы продолжить переписку с оператором.');
    }
  } catch (error) {
    setMessage('#request-message-status', error.message);
  } finally {
    button.disabled = false;
  }
});

$$('[data-close]').forEach((button) => button.addEventListener('click', () => button.closest('dialog')?.close()));
$$('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
}));
$('#menu-toggle').addEventListener('click', () => {
  const nav = $('.site-nav');
  const isOpen = nav.classList.toggle('is-open');
  $('#menu-toggle').setAttribute('aria-expanded', String(isOpen));
});
$$('.site-nav a').forEach((link) => link.addEventListener('click', () => {
  $('.site-nav').classList.remove('is-open');
  $('#menu-toggle').setAttribute('aria-expanded', 'false');
}));

async function boot() {
  try {
    const response = await fetch('/img/cars/credits.json');
    if (response.ok) photoCredits = await response.json();
  } catch {
  }
  const heroCredit = photoCredit('/img/hero-r8-4k.jpg');
  if (heroCredit) $('#hero-photo-credit')?.append(heroCredit);
  syncNotificationButton();
  if (state.token) {
    try {
      setSignedIn(await callApi('/auth/me'));
    } catch {
      clearSession();
    }
  } else {
    setSignedIn(null);
  }
  try {
    await loadReferences();
  } catch (error) {
    showToast(`Не удалось загрузить справочники: ${error.message}`, true);
  }
  await loadCars();
}

boot();
