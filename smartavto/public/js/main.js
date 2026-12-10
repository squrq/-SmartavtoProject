import { api } from './api.js';

// ЗАГОТОВКА для Вадима: пример загрузки каталога с индикатором и обработкой ошибок
const statusEl = document.getElementById('status');
const cardsEl = document.getElementById('cards');

async function loadCars() {
  statusEl.textContent = 'Загрузка…';
  try {
    const cars = await api('/cars');
    statusEl.textContent = cars.length ? '' : 'Автомобили не найдены';
    cardsEl.innerHTML = '';
    for (const car of cars) {
      const li = document.createElement('li');
      li.className = 'cards__item';
      li.textContent = `${car.brand} ${car.model}, ${car.year} — ${Number(car.price).toLocaleString('ru-RU')} ₸`; // textContent = защита от XSS
      cardsEl.append(li);
    }
  } catch (err) {
    statusEl.textContent = err.message;
  }
}
loadCars();
