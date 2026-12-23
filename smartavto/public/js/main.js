import { api } from './api.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = { token: localStorage.getItem('smartavto-token'), user: null, carForRequest: null };
const labels = {
  fuel: { petrol: 'Бензин', diesel: 'Дизель', hybrid: 'Гибрид', electric: 'Электро' },
  transmission: { automatic: 'Автомат', manual: 'Механика' },
  drive_type: { fwd: 'Передний', rwd: 'Задний', awd: 'Полный AWD', '4wd': 'Полный 4WD' },
  condition: { new: 'Новый', used: 'С пробегом' },
  role: { user: 'Пользователь', operator: 'Оператор', admin: 'Администратор' },
  status: { new: 'Новая', in_progress: 'В работе', done: 'Завершена', rejected: 'Отклонена' },
  requestType: { purchase: 'Покупка автомобиля', consultation: 'Консультация' },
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

function setSignedIn(user, token) {
  state.user = user;
  if (token) state.token = token;
  if (state.token) localStorage.setItem('smartavto-token', state.token);
  $('#auth-open').classList.toggle('hidden', Boolean(user));
  $('#dashboard-open').classList.toggle('hidden', !user);
  $('#logout').classList.toggle('hidden', !user);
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
    content.append(requestButton);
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

function openRequest(type = 'consultation', car = null) {
  state.carForRequest = car;
  const isPurchase = type === 'purchase';
  $('#request-title').textContent = isPurchase ? `Запрос по автомобилю` : 'Записаться на консультацию';
  $('#request-context').textContent = car
    ? `${car.brand} ${car.model} · ${formatPrice(car.price)}. Оставьте контакты, и специалист расскажет об автомобиле и условиях покупки.`
    : 'Оставьте контакты — специалист перезвонит и ответит на ваши вопросы.';
  $('#request-name').value = state.user?.full_name || '';
  $('#request-phone').value = state.user?.phone || '';
  $('#request-email').value = state.user?.email || '';
  $('#request-message').value = '';
  $('#request-form').dataset.type = type;
  $('#request-message-status').textContent = '';
  $('#request-dialog').showModal();
}

function openDashboard(tab = 'profile') {
  if (!state.user) return;
  const isStaff = ['admin', 'operator'].includes(state.user.role);
  $('#dashboard-title').textContent = isStaff ? 'Рабочий кабинет' : 'Личный кабинет';
  $('#dashboard-user').textContent = `${state.user.full_name} · ${state.user.email}`;
  $('#dashboard-role').textContent = labels.role[state.user.role];
  const tabInfo = [{ id: 'profile', title: 'Профиль' }, { id: 'my-requests', title: 'Мои обращения' }];
  if (isStaff) tabInfo.push({ id: 'requests', title: 'Очередь' });
  if (state.user.role === 'admin') tabInfo.push({ id: 'cars', title: 'Автомобили' }, { id: 'users', title: 'Пользователи' });
  const tabs = $('#dashboard-tabs');
  tabs.replaceChildren();
  tabInfo.forEach(({ id, title }) => {
    const button = node('button', `dashboard-tab${id === tab ? ' is-active' : ''}`, title);
    button.type = 'button';
    button.role = 'tab';
    button.setAttribute('aria-selected', String(id === tab));
    button.dataset.tab = id;
    button.addEventListener('click', () => switchDashboardTab(id));
    tabs.append(button);
  });
  $('#profile-panel').classList.toggle('hidden', tab !== 'profile');
  $('#my-requests-panel').classList.toggle('hidden', tab !== 'my-requests');
  $('#requests-panel').classList.toggle('hidden', tab !== 'requests');
  $('#cars-panel').classList.toggle('hidden', tab !== 'cars');
  $('#users-panel').classList.toggle('hidden', tab !== 'users');
  $('#dashboard-dialog').showModal();
  if (tab === 'profile') loadProfile();
  if (tab === 'my-requests') loadMyRequests();
  if (tab === 'requests') loadRequests();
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
  $('#requests-panel').classList.toggle('hidden', tab !== 'requests');
  $('#cars-panel').classList.toggle('hidden', tab !== 'cars');
  $('#users-panel').classList.toggle('hidden', tab !== 'users');
  if (tab === 'profile') loadProfile();
  if (tab === 'my-requests') loadMyRequests();
  if (tab === 'requests') loadRequests();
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
  if (request.message) primary.append(node('span', 'request-card__description', request.message));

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
  if (canManage) controls.append(statusSelect(request));
  else controls.append(node('span', 'request-status-label', labels.status[request.status] || 'Новая'));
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
  card.append(primary, contact, controls, thread);
  return card;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

async function loadRequestThread(request, container) {
  container.replaceChildren(node('p', 'panel-message', 'Загружаем переписку…'));
  try {
    const messages = await callApi(`/requests/${request.id}/messages`);
    container.replaceChildren();
    if (!messages.length) container.append(node('p', 'panel-message', 'Переписка начнётся, когда вы или оператор отправите первое сообщение.'));
    const list = node('div', 'request-thread__messages');
    for (const message of messages) {
      const own = Number(message.sender_user_id) === Number(state.user?.id);
      const item = node('article', `request-thread__message${own ? ' is-own' : ''}`);
      const sender = message.sender_name || 'Сотрудник SmartAvto';
      const role = labels.role[message.sender_role] || '';
      item.append(node('strong', '', `${sender}${role ? ` · ${role}` : ''}`));
      item.append(node('p', '', message.message));
      item.append(node('time', '', formatDate(message.created_at)));
      list.append(item);
    }
    if (messages.length) container.append(list);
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
    const requests = await callApi(`/requests${filter ? `?status=${encodeURIComponent(filter)}` : ''}`);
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
    const requests = await callApi('/requests/mine');
    const list = $('#my-request-list');
    list.replaceChildren();
    status.textContent = requests.length ? `Мои обращения: ${requests.length}` : 'Пока обращений нет. Вы можете записаться на консультацию.';
    for (const request of requests) list.append(createRequestCard(request));
  } catch (error) {
    status.textContent = error.message;
  }
}

function loadProfile() {
  if (!state.user) return;
  $('#profile-name').value = state.user.full_name || '';
  $('#profile-email').value = state.user.email || '';
  $('#profile-phone').value = state.user.phone || '';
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

function openCarEditor(car = null) {
  const form = $('#car-form');
  form.reset();
  $('#car-form-message').textContent = '';
  $('#spec-editor').replaceChildren();
  const fields = ['id', 'brand_id', 'model', 'body_type_id', 'year', 'price', 'condition', 'trim', 'color', 'fuel', 'transmission', 'engine_volume', 'horsepower', 'torque_nm', 'fuel_consumption', 'range_km', 'acceleration_seconds', 'top_speed_kmh', 'drive_type', 'mileage', 'doors', 'seats', 'warranty_months', 'description'];
  fields.forEach((key) => {
    const input = form.elements.namedItem(key);
    if (input && car && car[key] !== null && car[key] !== undefined) input.value = car[key];
  });
  if (car) {
    $('#car-editor-title').textContent = `Изменить ${car.brand} ${car.model}`;
    $('#car-images').value = (car.images || []).map((image) => image.url).join('\n');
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
  const images = String(data.get('images') || '').split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
  if (images.length > 8) throw new Error('Можно добавить не более 8 фотографий.');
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
  button.disabled = true;
  message.textContent = '';
  try {
    const body = carFormBody();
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
  const status = $('#user-lookup-status');
  const result = $('#user-result');
  result.classList.add('hidden');
  status.textContent = 'Ищем пользователя…';
  const phone = $('#user-phone').value.trim();
  try {
    const data = await callApi(`/admin/users?phone=${encodeURIComponent(phone)}`);
    if (!data.user) {
      status.textContent = 'Пользователь с таким номером телефона не найден.';
      return;
    }
    status.textContent = '';
    result.replaceChildren();
    const top = node('div', 'user-result__top');
    const identity = node('div', 'user-result__identity');
    identity.append(node('strong', '', data.user.full_name), node('span', '', `${data.user.phone} · ${data.user.email}`));
    const actions = node('div', 'user-result__actions');
    const select = node('select');
    select.setAttribute('aria-label', 'Роль пользователя');
    for (const [value, label] of Object.entries(labels.role)) {
      const option = node('option', '', label);
      option.value = value;
      option.selected = data.user.role === value;
      select.append(option);
    }
    const save = node('button', 'button button--accent', 'Сохранить роль');
    save.type = 'button';
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        const updated = await callApi(`/admin/users/${data.user.id}/role`, { method: 'PATCH', body: { role: select.value } });
        data.user = updated.user;
        select.value = updated.user.role;
        showToast(`Роль пользователя изменена: ${labels.role[updated.user.role]}`);
      } catch (error) {
        showToast(error.message, true);
      } finally {
        save.disabled = false;
      }
    });
    actions.append(select, save);
    top.append(identity, actions);
    result.append(top);
    result.classList.remove('hidden');
  } catch (error) {
    status.textContent = error.message;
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
$('#auth-open').addEventListener('click', () => {
  setAuthMode('login');
  $('#auth-form').reset();
  $('#auth-dialog').showModal();
});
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
    showToast(`Здравствуйте, ${data.user.full_name}!`);
  } catch (error) {
    setMessage('#auth-message', error.message);
  } finally {
    submit.disabled = false;
  }
});

$('#logout').addEventListener('click', () => {
  clearSession();
  showToast('Вы вышли из личного кабинета');
});
$('#dashboard-open').addEventListener('click', () => openDashboard());
$('#request-status-filter').addEventListener('change', loadRequests);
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
$('#add-spec').addEventListener('click', () => addSpecRow());
$('#user-lookup').addEventListener('submit', findUser);
$$('[data-consultation]').forEach((button) => button.addEventListener('click', () => openRequest()));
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
    await callApi('/requests', { method: 'POST', body });
    $('#request-dialog').close();
    form.reset();
    state.carForRequest = null;
    showToast('Запрос отправлен. Специалист свяжется с вами.');
    if (state.user) loadMyRequests();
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
