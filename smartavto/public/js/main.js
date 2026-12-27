import { api } from './api.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const page = ({ '/catalog': 'catalog', '/cabinet': 'cabinet' })[location.pathname.replace(/\/$/, '')] || 'home';
document.body.dataset.page = page;
$$('[data-route]').forEach(link => {
  if (link.dataset.route === page) link.setAttribute('aria-current', 'page');
});
const state = { token: localStorage.getItem('smartavto-token'), user: null, carForRequest: null };
let photoCredits = {};
let pendingRequest = null;
let requestedThread = new URLSearchParams(location.search).get('request');
let supportUnreadMessages = 0;
let watchedSupport = { id: null, lastMessageId: 0, status: null, managerName: '' };
let selectedSupportRequestId = null;
let supportConversations = [];
let supportNewConversation = false;
const supportMessageIds = new Map();
const supportUnreadByRequest = new Map();
let staffUnreadMessages = 0;
let staffKnownRequestIds = null;
const staffMessageIds = new Map();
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

const validationForms = new WeakMap();
const PHONE_PATTERN = /^\+?[0-9\s()-]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
let validationFieldId = 0;

function passwordBytes(value) {
  return new TextEncoder().encode(value).length;
}

function checkText(value, { label, min = 0, max = Infinity, required = false, trim = true } = {}) {
  const text = trim ? value.trim() : value;
  if (required && !text) return `${label}: заполните поле.`;
  if (!text && !required) return '';
  if (text.length < min) return `${label}: не менее ${min} символов.`;
  if (text.length > max) return `${label}: не более ${max} символов.`;
  return '';
}

function checkEmail(value, { required = false } = {}) {
  const email = value.trim();
  if (!email) return required ? 'Введите email.' : '';
  if (email.length > 120) return 'Email: не более 120 символов.';
  return EMAIL_PATTERN.test(email) ? '' : 'Введите корректный email, например name@example.com.';
}

function checkPhone(value, { required = false, minDigits = 10, maxDigits = 15, minLength = 0, maxLength = 25 } = {}) {
  const phone = value.trim();
  if (!phone) return required ? 'Введите номер телефона.' : '';
  if (phone.length < minLength || phone.length > maxLength) {
    return `Телефон должен содержать от ${minLength || 1} до ${maxLength} символов.`;
  }
  if (!PHONE_PATTERN.test(phone)) return 'Используйте цифры, пробелы, скобки, дефисы и знак + в начале.';
  const digits = phone.replace(/\D/g, '').length;
  return digits >= minDigits && digits <= maxDigits
    ? '' : `Номер телефона должен содержать от ${minDigits} до ${maxDigits} цифр.`;
}

function checkNumber(value, { label, required = false, min = -Infinity, max = Infinity, integer = false, exclusiveMin = false } = {}) {
  if (value.trim() === '') return required ? `${label}: заполните поле.` : '';
  const number = Number(value);
  if (!Number.isFinite(number)) return `${label}: введите число.`;
  if (integer && !Number.isInteger(number)) return `${label}: введите целое число.`;
  if ((exclusiveMin ? number <= min : number < min) || number > max) {
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return exclusiveMin
        ? `${label}: должно быть больше ${min} и не больше ${max}.`
        : `${label}: допустимо от ${min} до ${max}.`;
    }
    if (Number.isFinite(min)) return `${label}: значение должно быть ${exclusiveMin ? 'больше' : 'не меньше'} ${min}.`;
    return `${label}: значение должно быть не больше ${max}.`;
  }
  return '';
}

function checkPhoneOrEmail(value) {
  const identifier = value.trim();
  if (!identifier) return 'Введите email или номер телефона.';
  if (identifier.length > 120) return 'Email или телефон: не более 120 символов.';
  return identifier.includes('@')
    ? checkEmail(identifier, { required: true })
    : checkPhone(identifier, { required: true, maxLength: 120 });
}

function validationMessageNode(input, form) {
  let errorId = input.dataset.validationErrorId;
  if (!errorId) {
    if (!input.id) input.id = `validation-field-${++validationFieldId}`;
    errorId = `${input.id}-error`;
    input.dataset.validationErrorId = errorId;
  }
  let error = document.getElementById(errorId);
  if (!error) {
    error = node('span', 'field-error');
    error.id = errorId;
    error.setAttribute('role', 'alert');
    const userLookup = input.closest('.user-lookup');
    const specRow = input.closest('.spec-row');
    const field = input.closest('.field');
    if (userLookup) input.closest('div').after(error);
    else if (specRow) specRow.append(error);
    else if (field) field.append(error);
    else input.after(error);
  }
  return error;
}

function showFieldError(input, message, form) {
  const error = validationMessageNode(input, form);
  error.textContent = message;
  input.setAttribute('aria-invalid', 'true');
  const describedBy = new Set((input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
  describedBy.add(error.id);
  input.setAttribute('aria-describedby', [...describedBy].join(' '));
  input.classList.add('is-invalid');
}

function clearFieldError(input) {
  const errorId = input.dataset.validationErrorId;
  if (errorId) document.getElementById(errorId)?.remove();
  input.removeAttribute('aria-invalid');
  input.classList.remove('is-invalid');
  if (errorId && input.hasAttribute('aria-describedby')) {
    const remaining = input.getAttribute('aria-describedby').split(/\s+/).filter(id => id && id !== errorId);
    if (remaining.length) input.setAttribute('aria-describedby', remaining.join(' '));
    else input.removeAttribute('aria-describedby');
  }
}

function validateInput(input, validate, form) {
  const message = validate(input.value, input, form);
  if (message) return message;
  return input.validity?.badInput ? 'Введите корректное число.' : '';
}

function validateForm(form) {
  const config = validationForms.get(form);
  if (!config) return true;
  let firstInvalid = null;
  Object.entries(config.fields).forEach(([name, validate]) => {
    const input = form.elements.namedItem(name);
    if (!input || input.disabled || input.closest('.hidden')) return;
    const message = validateInput(input, validate, form);
    clearFieldError(input);
    if (message) {
      showFieldError(input, message, form);
      firstInvalid ||= input;
    }
  });
  config.checks.forEach(check => {
    const result = check(form) || [];
    result.forEach(({ input, message }) => {
      if (!input || !message) return;
      showFieldError(input, message, form);
      firstInvalid ||= input;
    });
  });
  if (firstInvalid) {
    firstInvalid.focus();
    firstInvalid.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return false;
  }
  return true;
}

function bindValidation(form, fields, checks = []) {
  const config = { fields, checks };
  validationForms.set(form, config);
  form.noValidate = true;
  form.addEventListener('focusout', event => {
    const input = event.target;
    const validate = input?.name && config.fields[input.name];
    if (!validate || input.disabled || input.closest('.hidden')) return;
    const message = validateInput(input, validate, form);
    if (message) showFieldError(input, message, form);
    else clearFieldError(input);
  });
  form.addEventListener('input', event => {
    const input = event.target;
    if (!input?.hasAttribute('aria-invalid') || !input.name || !config.fields[input.name]) return;
    const message = validateInput(input, config.fields[input.name], form);
    if (message) showFieldError(input, message, form);
    else clearFieldError(input);
  });
  form.addEventListener('reset', () => window.setTimeout(() => {
    $$('[data-validation-error-id]', form).forEach(clearFieldError);
  }, 0));
}

const profileFieldRules = {
  full_name: value => checkText(value, { label: 'Имя', min: 2, max: 100, required: true }),
  email: value => checkEmail(value, { required: true }),
  phone: value => checkPhone(value, { required: true }),
};

function checkEnum(value, label, allowed, { required = true } = {}) {
  if (!value && !required) return '';
  return allowed.includes(value) ? '' : `${label}: выберите значение из списка.`;
}

const requestFieldRules = {
  name: value => checkText(value, { label: 'Имя', min: 2, max: 100, required: true }),
  phone: value => checkPhone(value, { required: true, minLength: 10, maxLength: 25 }),
  email: value => checkEmail(value),
  message: value => checkText(value, { label: 'Сообщение', max: 1000 }),
};

const carFieldRules = {
  brand_id: value => checkNumber(value, { label: 'Марка', min: 1, integer: true, required: true }),
  body_type_id: value => checkNumber(value, { label: 'Тип кузова', min: 1, integer: true, required: true }),
  model: value => checkText(value, { label: 'Модель', min: 1, max: 80, required: true }),
  year: value => checkNumber(value, { label: 'Год выпуска', min: 1990, max: 2100, integer: true, required: true }),
  price: value => checkNumber(value, { label: 'Цена', min: 0, exclusiveMin: true, required: true }),
  condition: value => checkEnum(value, 'Состояние', ['new', 'used']),
  trim: value => checkText(value, { label: 'Комплектация', max: 80 }),
  color: value => checkText(value, { label: 'Цвет', max: 30 }),
  fuel: value => checkEnum(value, 'Топливо', ['petrol', 'diesel', 'hybrid', 'electric']),
  transmission: value => checkEnum(value, 'Коробка передач', ['manual', 'automatic']),
  engine_volume: value => checkNumber(value, { label: 'Объём двигателя', min: 0, max: 10 }),
  horsepower: value => checkNumber(value, { label: 'Мощность', min: 1, max: 3000, integer: true }),
  torque_nm: value => checkNumber(value, { label: 'Крутящий момент', min: 1, max: 5000, integer: true }),
  fuel_consumption: value => checkNumber(value, { label: 'Расход топлива', min: 0, max: 100 }),
  range_km: value => checkNumber(value, { label: 'Запас хода', min: 0, max: 3000, integer: true }),
  acceleration_seconds: value => checkNumber(value, { label: 'Разгон 0–100 км/ч', min: 0.1, max: 60 }),
  top_speed_kmh: value => checkNumber(value, { label: 'Максимальная скорость', min: 1, max: 500, integer: true }),
  drive_type: value => checkEnum(value, 'Привод', ['fwd', 'rwd', 'awd', '4wd'], { required: false }),
  mileage: value => checkNumber(value, { label: 'Пробег', min: 0, integer: true }),
  doors: value => checkNumber(value, { label: 'Количество дверей', min: 2, max: 6, integer: true }),
  seats: value => checkNumber(value, { label: 'Количество мест', min: 1, max: 12, integer: true }),
  warranty_months: value => checkNumber(value, { label: 'Гарантия', min: 0, max: 120, integer: true }),
  description: value => checkText(value, { label: 'Описание', max: 2000 }),
};

const carFormChecks = [form => {
  const errors = [];
  const rows = $$('.spec-row', $('#spec-editor'));
  const firstSpec = rows[0]?.querySelector('input');
  if (rows.length > 15 && firstSpec) errors.push({ input: firstSpec, message: 'Можно добавить не более 15 дополнительных характеристик.' });
  const seen = new Set();
  rows.forEach(row => {
    const [nameInput, valueInput] = row.querySelectorAll('input');
    const name = nameInput.value.trim();
    const value = valueInput.value.trim();
    if (!name && !value) return;
    if (!name) errors.push({ input: nameInput, message: 'Введите название характеристики.' });
    else if (name.length > 80) errors.push({ input: nameInput, message: 'Название: не более 80 символов.' });
    if (!value) errors.push({ input: valueInput, message: 'Введите значение характеристики.' });
    else if (value.length > 255) errors.push({ input: valueInput, message: 'Значение: не более 255 символов.' });
    const normalized = name.toLocaleLowerCase();
    if (name && seen.has(normalized)) errors.push({ input: nameInput, message: 'Названия дополнительных характеристик должны быть уникальными.' });
    if (name) seen.add(normalized);
  });
  if (carPhotos.length > 8) errors.push({ input: $('#car-photos'), message: 'Можно добавить не более 8 фотографий.' });
  return errors;
}];

bindValidation($('#filters'), {
  q: value => checkText(value, { label: 'Поиск', max: 60 }),
  minPrice: value => checkNumber(value, { label: 'Цена от', min: 0 }),
  maxPrice: value => checkNumber(value, { label: 'Цена до', min: 0 }),
}, [form => {
  const min = form.elements.namedItem('minPrice').value;
  const max = form.elements.namedItem('maxPrice').value;
  return min !== '' && max !== '' && Number(max) < Number(min)
    ? [{ input: form.elements.namedItem('maxPrice'), message: 'Цена «до» не может быть меньше цены «от».' }]
    : [];
}]);
bindValidation($('#profile-form'), profileFieldRules);
bindValidation($('#auth-form'), {
  full_name: value => checkText(value, { label: 'Имя', min: 2, max: 100, required: true }),
  email: value => checkEmail(value, { required: true }),
  identifier: checkPhoneOrEmail,
  phone: value => checkPhone(value, { required: true }),
  password: (value, input, form) => checkPassword(value, form),
});
bindValidation($('#request-form'), requestFieldRules);
bindValidation($('#support-form'), {
  message: value => checkText(value, { label: 'Сообщение', min: 1, max: 2000, required: true }),
});
bindValidation($('#user-lookup'), {
  phone: value => checkPhone(value, { required: true, minDigits: 3, maxDigits: 15 }),
});
bindValidation($('#car-form'), carFieldRules, carFormChecks);

function checkPassword(value, form) {
  if (!value) return 'Введите пароль.';
  if (passwordBytes(value) > 72) return 'Пароль не должен превышать 72 байта в UTF-8.';
  if (form.dataset.mode !== 'register') return '';
  if (value.length < 8 || value.length > 72) return 'Пароль должен содержать от 8 до 72 символов.';
  if (!/[A-Za-z]/.test(value)) return 'Добавьте в пароль хотя бы одну латинскую букву.';
  if (!/\d/.test(value)) return 'Добавьте в пароль хотя бы одну цифру.';
  return '';
}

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

function announce(title, message) {
  if (document.hidden && supportNotificationEnabled()) {
    try { new Notification(title, { body: message, tag: 'smartavto-chat' }); } catch { /* browser notifications may be unavailable */ }
  } else {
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
    const requestButton = node('button', 'button button--accent', 'Узнать условия покупки ↗');
    requestButton.type = 'button';
    requestButton.addEventListener('click', () => openRequest('purchase', car));
    const chatButton = node('button', 'button button--quiet car-detail__chat-button', 'Спросить в чате');
    chatButton.type = 'button';
    chatButton.addEventListener('click', () => openRequest('consultation', car));
    const actions = node('div', 'car-detail__actions');
    actions.append(requestButton, chatButton);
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
  if (registering) $('#auth-password').setAttribute('minlength', '8');
  else $('#auth-password').removeAttribute('minlength');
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
  $$('[data-validation-error-id]', $('#auth-form')).forEach(clearFieldError);
  setMessage('#auth-message');
}

function openRequest(type = 'consultation', car = null) {
  if (car && !state.user) {
    pendingRequest = { type, car };
    openAuth();
    showToast('Войдите, чтобы отправить автомобиль менеджеру в чат.');
    return;
  }
  state.carForRequest = car;
  const isPurchase = type === 'purchase';
  $('#request-title').textContent = isPurchase ? 'Заявка на покупку' : car ? 'Вопрос об автомобиле' : 'Записаться на консультацию';
  $('#request-context').textContent = car
    ? `${car.brand} ${car.model} · ${formatPrice(car.price)}. ${isPurchase ? 'Заявка появится в переписке с менеджером; оплата на сайте не производится.' : 'Выбранный автомобиль будет приложен к переписке с менеджером.'}`
    : 'Оставьте контакты — специалист перезвонит и ответит на ваши вопросы.';
  $('#request-name').value = state.user?.full_name || '';
  $('#request-phone').value = state.user?.phone || '';
  $('#request-email').value = state.user?.email || '';
  $('#request-message').value = '';
  $$('[data-validation-error-id]', $('#request-form')).forEach(clearFieldError);
  $('#request-form').dataset.type = type;
  $('#request-message-status').textContent = '';
  $('#request-dialog').showModal();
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
    if (id === 'support' || id === 'requests') {
      const count = id === 'support' ? supportUnreadMessages : staffUnreadMessages;
      const badge = node('span', 'dashboard-tab__badge');
      badge.setAttribute('aria-label', 'Новые сообщения');
      badge.hidden = count < 1;
      badge.textContent = count > 9 ? '9+' : String(count);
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
  if (tab === 'support') loadSupport();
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
  const card = node('article', 'request-card');
  const primary = node('div', 'request-card__primary');
  primary.append(node('strong', '', request.name), node('span', '', `${labels.requestType[request.type] || 'Обращение'}${request.car ? ` · ${request.car}` : ''}`));
  if (request.manager_name) primary.append(node('span', 'request-card__manager', `Ответственный: ${request.manager_name}`));
  if (request.message) primary.append(node('span', 'request-card__description', request.message));
  if (request.car_snapshot?.price) {
    primary.append(node('span', 'request-card__manager', `Цена при заявке: ${formatPrice(request.car_snapshot.price)}`));
  }

  const contact = node('div', 'request-card__contact');
  const tel = node('a', '', request.phone);
  tel.href = `tel:${request.phone.replace(/[^+\d]/g, '')}`;
  contact.append(tel);
  if (request.email) {
    const mail = node('a', '', request.email);
    mail.href = `mailto:${request.email}`;
    contact.append(mail);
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
  card.append(primary, contact, controls);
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

function renderThreadMessages(messages) {
  const list = node('div', 'request-thread__messages');
  if (!messages.length) list.append(node('p', 'panel-message', 'Сообщений пока нет.'));
  for (const message of messages) {
    const own = Number(message.sender_user_id) === Number(state.user?.id);
    const item = node('article', `request-thread__message${own ? ' is-own' : ''}`);
    const sender = message.sender_name || 'SmartAvto';
    const role = labels.role[message.sender_role] || '';
    const identity = node('div', 'thread-identity');
    const avatar = node('span', 'avatar avatar--small');
    paintAvatar(avatar, { full_name: sender, avatar_url: message.sender_avatar });
    identity.append(avatar, node('strong', '', `${sender}${role ? ` · ${role}` : ''}`));
    item.append(identity, node('p', '', message.message), node('time', '', formatDate(message.created_at)));
    list.append(item);
  }
  return list;
}

async function loadRequestThread(request, container) {
  container.replaceChildren(node('p', 'panel-message', 'Загружаем переписку…'));
  try {
    const messages = await callApi(`/requests/${request.id}/messages`);
    container.replaceChildren();
    container.dataset.status = request.status;
    container.dataset.managerName = request.manager_name || '';
    container.dataset.lastMessageId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
    if (request.manager_name) {
      container.append(node('p', 'request-thread__assigned', `Ваш оператор: ${request.manager_name}`));
    } else if (!request.assigned_operator_id && state.user?.role === 'user') {
      container.append(node('p', 'request-thread__assigned', 'Оператор ещё не принял обращение. Вы можете оставить сообщение.'));
    }
    if (request.car) {
      const vehicle = node('div', 'request-vehicle-share');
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
      container.append(vehicle);
    }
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
      bindValidation(form, {
        message: value => checkText(value, { label: 'Сообщение', min: 1, max: 2000, required: true }),
      });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
        if (!validateForm(form)) return;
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
    status.textContent = requests.length ? `Мои обращения: ${requests.length}` : 'Пока обращений нет. Вы можете записаться на консультацию.';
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
  return ({
    support: 'Обращение в поддержку',
    consultation: 'Консультация',
    purchase: 'Покупка автомобиля',
  })[request.type] || 'Обращение';
}

function updateSupportUnreadTotal() {
  supportUnreadMessages = [...supportUnreadByRequest.values()].reduce((total, count) => total + count, 0);
  updateSupportUnread();
}

function clearSupportUnread(requestId) {
  supportUnreadByRequest.delete(String(requestId));
  updateSupportUnreadTotal();
}

function renderSupportConversations(requests) {
  const container = $('#support-conversations');
  container.replaceChildren();
  const count = requests.length;
  const countLabel = count % 10 === 1 && count % 100 !== 11
    ? `${count} обращение`
    : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14)
      ? `${count} обращения` : `${count} обращений`;
  $('#support-conversation-count').textContent = countLabel;
  if (!count) {
    container.append(node('p', 'support-chat__conversation-empty', 'Открытых обращений пока нет. Нажмите «+ Новое», чтобы написать оператору.'));
    return;
  }
  for (const request of requests) {
    const button = node('button', `support-chat__conversation${String(request.id) === String(selectedSupportRequestId) ? ' is-active' : ''}`);
    button.type = 'button';
    button.dataset.requestId = request.id;
    button.setAttribute('aria-current', String(String(request.id) === String(selectedSupportRequestId)));
    const unread = supportUnreadByRequest.get(String(request.id)) || 0;
    button.append(
      node('strong', '', supportConversationTitle(request)),
      node('span', '', request.car || request.message || 'Переписка с оператором'),
      node('small', '', `${labels.status[request.status] || 'Открыто'}${unread ? ` · ${unread} новых` : ''}`),
    );
    button.addEventListener('click', () => {
      supportNewConversation = false;
      selectedSupportRequestId = String(request.id);
      loadSupport(String(request.id));
    });
    container.append(button);
  }
}

function showEmptySupportConversation() {
  const list = $('#support-list');
  list.dataset.requestId = '';
  list.dataset.requestStatus = '';
  list.dataset.status = '';
  list.dataset.managerName = '';
  list.replaceChildren(node('p', 'support-chat__empty', supportNewConversation
    ? 'Напишите первое сообщение, чтобы начать новое обращение.'
    : 'Выберите открытый чат или начните новое обращение.'));
  $('#support-operator').textContent = 'Команда SmartAvto';
  $('#support-chat-status').textContent = supportNewConversation
    ? 'Новое обращение в поддержку' : 'Выберите обращение или начните новое';
  watchedSupport = { id: null, lastMessageId: 0, status: null, managerName: '' };
}

async function loadSupport(preferredId = selectedSupportRequestId) {
  const list = $('#support-list');
  list.replaceChildren(node('p', 'panel-message', 'Загружаем переписку…'));
  try {
    const requests = await callApi('/requests/mine');
    supportConversations = requests.filter(request => ['support', 'consultation', 'purchase'].includes(request.type)
      && ['new', 'in_progress'].includes(request.status));
    if (!supportNewConversation) {
      const preferred = supportConversations.find(request => String(request.id) === String(preferredId));
      selectedSupportRequestId = preferred ? String(preferred.id) : String(supportConversations[0]?.id || '') || null;
    }
    renderSupportConversations(supportConversations);
    const request = supportConversations.find(item => String(item.id) === String(selectedSupportRequestId));
    if (!request) {
      selectedSupportRequestId = null;
      showEmptySupportConversation();
      return;
    }
    const messages = await callApi(`/requests/${request.id}/messages`);
    list.dataset.requestId = request.id;
    list.dataset.requestStatus = request.status;
    list.dataset.status = request.status;
    list.dataset.managerName = request.manager_name || '';
    const lastMessageId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
    supportMessageIds.set(String(request.id), lastMessageId);
    clearSupportUnread(request.id);
    renderSupportConversations(supportConversations);
    list.dataset.lastMessageId = lastMessageId;
    watchedSupport = { id: request.id, lastMessageId, status: request.status, managerName: request.manager_name || '' };
    list.replaceChildren(renderThreadMessages(messages));
    $('#support-operator').textContent = request.manager_name || 'Команда SmartAvto';
    $('#support-chat-status').textContent = `${supportConversationTitle(request)} · ${labels.status[request.status] || 'Открыто'}`;
    list.scrollTop = list.scrollHeight;
  } catch (error) {
    list.replaceChildren(node('p', 'form-message', error.message));
    $('#support-chat-status').textContent = 'Не удалось загрузить переписку';
  }
}

async function refreshOpenThreads() {
  if (!state.user || page !== 'cabinet') return;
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
      const request = requestsById.get(String(thread.dataset.requestId));
      const messages = await callApi(`/requests/${thread.dataset.requestId}/messages`);
      $('.request-thread__messages', thread)?.replaceWith(renderThreadMessages(messages));
      const lastMessageId = Number(thread.dataset.lastMessageId || 0);
      const incoming = messages.filter(message => Number(message.id) > lastMessageId
        && Number(message.sender_user_id) !== Number(state.user.id));
      if (incoming.length) {
        const latest = incoming[incoming.length - 1];
        announce(latest.sender_name || 'Новое сообщение', latest.message);
        if (isStaff) staffMessageIds.set(String(thread.dataset.requestId), Number(latest.id));
      }
      thread.dataset.lastMessageId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), lastMessageId);
      if (request && thread.dataset.status && thread.dataset.status !== request.status) {
        announce('Статус заявки изменён', labels.status[request.status] || request.status);
      }
      if (request) {
        thread.dataset.status = request.status;
        thread.dataset.managerName = request.manager_name || '';
        let assigned = $('.request-thread__assigned', thread);
        const assignedText = request.manager_name
          ? `Ваш оператор: ${request.manager_name}`
          : state.user.role === 'user' ? 'Оператор ещё не принял обращение. Вы можете оставить сообщение.' : '';
        if (assignedText && !assigned) {
          assigned = node('p', 'request-thread__assigned');
          thread.prepend(assigned);
        }
        if (assigned) assigned.textContent = assignedText;
        if (['done', 'rejected'].includes(request.status) && $('.request-thread__form', thread)) {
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
    const monitored = requests.filter(request => ['new', 'in_progress'].includes(request.status)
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
            if ($('.dashboard-tab.is-active')?.dataset.tab !== 'requests') {
              staffUnreadMessages += incoming.length;
              updateStaffUnread();
            }
            announce(latest.sender_name || 'Новое сообщение', latest.message);
          }
          staffMessageIds.set(String(request.id), Math.max(knownId, latestId));
        }
      } catch {
      }
    }
    return;
  }
  const activeConversations = requests.filter(request => ['support', 'consultation', 'purchase'].includes(request.type)
    && ['new', 'in_progress'].includes(request.status));
  supportConversations = activeConversations;
  const activeIds = new Set(activeConversations.map(request => String(request.id)));
  for (const id of supportUnreadByRequest.keys()) {
    if (!activeIds.has(id)) supportUnreadByRequest.delete(id);
  }
  for (const id of supportMessageIds.keys()) {
    if (!activeIds.has(id)) supportMessageIds.delete(id);
  }
  updateSupportUnreadTotal();
  if (!supportNewConversation && !activeConversations.some(request => String(request.id) === String(selectedSupportRequestId))) {
    selectedSupportRequestId = String(activeConversations[0]?.id || '') || null;
    watchedSupport = { id: null, lastMessageId: 0, status: null, managerName: '' };
  }
  renderSupportConversations(activeConversations);
  const supportVisible = $('.dashboard-tab.is-active')?.dataset.tab === 'support';
  const supportList = $('#support-list');
  for (const request of activeConversations) {
    const requestId = String(request.id);
    try {
      const messages = await callApi(`/requests/${request.id}/messages`);
      const latestId = messages.reduce((max, message) => Math.max(max, Number(message.id) || 0), 0);
      const knownId = supportMessageIds.get(requestId);
      if (knownId === undefined) supportMessageIds.set(requestId, latestId);
      else {
        const incoming = messages.filter(message => Number(message.id) > knownId
          && Number(message.sender_user_id) !== Number(state.user.id));
        const isVisibleConversation = supportVisible && String(selectedSupportRequestId) === requestId
          && String(supportList.dataset.requestId) === requestId;
        if (incoming.length && !isVisibleConversation) {
          supportUnreadByRequest.set(requestId, (supportUnreadByRequest.get(requestId) || 0) + incoming.length);
          updateSupportUnreadTotal();
          const latest = incoming[incoming.length - 1];
          announce(latest.sender_name || 'Новое сообщение', latest.message);
        }
        if (watchedSupport.id && String(watchedSupport.id) === requestId) {
          if (watchedSupport.status !== request.status && !isVisibleConversation) {
            announce('Статус обращения', labels.status[request.status] || request.status);
          }
          if (!isVisibleConversation && watchedSupport.managerName !== (request.manager_name || '') && request.manager_name) {
            announce('Оператор подключился', request.manager_name);
          }
          watchedSupport = { id: request.id, lastMessageId: Math.max(latestId, knownId), status: request.status, managerName: request.manager_name || '' };
        }
        supportMessageIds.set(requestId, Math.max(latestId, knownId));
        if (isVisibleConversation) {
          const wasNearBottom = supportList.scrollHeight - supportList.scrollTop - supportList.clientHeight < 48;
          $('.request-thread__messages', supportList)?.replaceWith(renderThreadMessages(messages));
          supportList.dataset.lastMessageId = latestId;
          supportList.dataset.requestStatus = request.status;
          supportList.dataset.status = request.status;
          supportList.dataset.managerName = request.manager_name || '';
          $('#support-operator').textContent = request.manager_name || 'Команда SmartAvto';
          $('#support-chat-status').textContent = `${supportConversationTitle(request)} · ${labels.status[request.status] || 'Открыто'}`;
          if (wasNearBottom) supportList.scrollTop = supportList.scrollHeight;
        }
      }
    } catch {
    }
  }
  renderSupportConversations(activeConversations);
  const supportRequest = activeConversations.find(request => String(request.id) === String(selectedSupportRequestId));
  if (!supportRequest && !supportNewConversation) showEmptySupportConversation();
  else if (supportRequest && supportVisible && String(supportList.dataset.requestId) !== String(supportRequest.id)) {
    await loadSupport(supportRequest.id);
  }
}

window.setInterval(refreshOpenThreads, 12000);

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
    if (!response.ok) throw new Error(result?.message || 'Не удалось загрузить фотографии');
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
  if (!validateForm(form)) return;
  const id = form.elements.namedItem('id').value;
  const button = $('button[type="submit"]', form);
  const message = $('#car-form-message');
  button.disabled = true;
  message.textContent = '';
  try {
    const body = carFormBody();
    body.images = await uploadCarPhotos();
    await callApi(id ? `/cars/${id}` : '/cars', { method: id ? 'PUT' : 'POST', body });
    $('#car-editor-dialog').close();
    showToast(id ? 'Карточка автомобиля обновлена' : 'Автомобиль добавлен в каталог');
    await Promise.all([loadAdminCars(), loadCars()]);
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

async function findUser(event) {
  event.preventDefault();
  if (!validateForm(event.currentTarget)) return;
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
    const stateLabel = node('span', `user-state${user.is_blocked ? ' is-blocked' : ''}`, user.is_blocked ? 'Заблокирован' : 'Активен');
    heading.append(identity, stateLabel);
    detail.append(heading);

    const meta = node('div', 'user-detail__meta');
    const created = new Date(user.created_at);
    const createdText = Number.isNaN(created.getTime()) ? '—'
      : new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(created);
    meta.append(node('p', '', `ID: ${user.id}`), node('p', '', `Зарегистрирован: ${createdText}`));
    if (user.is_blocked && user.block_reason) meta.append(node('p', '', `Причина блокировки: ${user.block_reason}`));
    detail.append(meta);

    const editForm = node('form', 'user-edit-form');
    editForm.innerHTML = '';
    const nameField = node('label', 'field');
    nameField.append(node('span', '', 'Имя'), Object.assign(node('input'), { name: 'full_name', required: true, minLength: 2, maxLength: 100, value: user.full_name }));
    const emailField = node('label', 'field');
    emailField.append(node('span', '', 'Email'), Object.assign(node('input'), { name: 'email', type: 'email', required: true, maxLength: 120, value: user.email }));
    const phoneField = node('label', 'field');
    phoneField.append(node('span', '', 'Телефон'), Object.assign(node('input'), { name: 'phone', type: 'tel', required: true, maxLength: 25, value: user.phone || '' }));
    const saveProfile = node('button', 'button button--dark', 'Сохранить данные');
    saveProfile.type = 'submit';
    editForm.append(nameField, emailField, phoneField, saveProfile);
    bindValidation(editForm, profileFieldRules);
    editForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!validateForm(editForm)) return;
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

    const requestHeading = node('h4', 'user-detail__section-title', `Заявки и обращения (${user.requests?.length || 0})`);
    detail.append(requestHeading);
    const requests = node('div', 'user-detail__requests');
    (user.requests || []).forEach((request) => {
      const row = node('article', 'user-request-row');
      const label = `${labels.requestType[request.type] || request.type} · ${labels.status[request.status] || request.status}`;
      row.append(node('strong', '', `№${request.id} · ${label}`));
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
  if (!validateForm(event.currentTarget)) return;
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
  if (!validateForm(form)) return;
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
    setMessage('#auth-message', error.message);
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
  const data = new FormData();
  data.append('avatar', file);
  const chooseButton = $('#avatar-choose');
  const removeButton = $('#avatar-remove');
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
});
$('#avatar-choose').addEventListener('click', () => $('#avatar-file').click());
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
  if (!validateForm(form)) return;
  const message = $('#support-message').value.trim();
  const button = $('button[type="submit"]', form);
  button.disabled = true;
  setMessage('#support-status');
  try {
    let requestId = selectedSupportRequestId;
    if (selectedSupportRequestId && !supportNewConversation) {
      await callApi(`/requests/${selectedSupportRequestId}/messages`, { method: 'POST', body: { message } });
    } else {
      const request = await callApi('/requests/support', { method: 'POST', body: { message, new_conversation: true } });
      requestId = request.id;
    }
    form.reset();
    supportNewConversation = false;
    selectedSupportRequestId = String(requestId || '') || null;
    await loadSupport(selectedSupportRequestId);
    showToast('Сообщение отправлено в поддержку');
  } catch (error) {
    setMessage('#support-status', error.message);
  } finally {
    button.disabled = false;
  }
});
$('#support-new-chat').addEventListener('click', () => {
  supportNewConversation = true;
  selectedSupportRequestId = null;
  renderSupportConversations(supportConversations);
  showEmptySupportConversation();
  $('#support-message').focus();
});
$('#support-notifications').addEventListener('click', enableSupportNotifications);
$('#staff-notifications').addEventListener('click', enableSupportNotifications);
$('#request-status-filter').addEventListener('change', loadRequests);
$('#request-type-filter').addEventListener('change', loadRequests);
$('#queue-refresh').addEventListener('click', loadRequests);
$('#profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!validateForm(form)) return;
  const button = $('button[type="submit"]', form);
  button.disabled = true;
  setMessage('#profile-message');
  try {
    const body = Object.fromEntries(new FormData(form));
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
  if (carPhotos.length + files.length > 8 || files.some(file => file.size > 10 * 1024 * 1024
    || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
    message.textContent = 'Выберите до 8 фотографий JPEG, PNG или WebP размером до 10 МБ каждая.';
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
$$('[data-consultation]').forEach((button) => button.addEventListener('click', () => openRequest()));
$('#request-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!validateForm(form)) return;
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
    if (body.type === 'purchase') {
      location.assign(`/cabinet?tab=my-requests&request=${created.id}`);
    } else if (state.user) loadMyRequests();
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
