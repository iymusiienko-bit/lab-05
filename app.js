// ==========================================
// ГЛОБАЛЬНИЙ СТАН ДОДАТКУ ТА ЕЛЕМЕНТИ DOM
// ==========================================

// Глобальні змінні для збереження стану
let tasks = [];            // Масив для збереження завдань
let currentFilter = 'all'; // Поточний фільтр: 'all', 'active', 'completed'
let searchQuery = '';     // Поточний рядок пошуку

// Пошук необхідних DOM-елементів
const taskForm = document.getElementById('task-form');
const taskInput = document.getElementById('task-input');
const addTaskBtn = document.getElementById('add-task-btn');
const taskList = document.querySelector('.task-list');
const searchInput = document.querySelector('.search-input');
const taskCounter = document.getElementById('task-counter');
const loader = document.getElementById('loader');
const userInfoBlock = document.getElementById('user-info');
const filterButtons = document.querySelectorAll('.filter-btn');

// ==========================================
// ДОПОМІЖНІ UX-ФУНКЦІЇ (ЛОАДЕР ТА ПОМИЛКИ)
// ==========================================

function showLoader() {
    loader.classList.remove('hidden');
}

function hideLoader() {
    loader.classList.add('hidden');
}

function showError(message) {
    alert(message); // Зрозуміле та просте вікно помилки для користувача
}

// Функція оптимізації пошуку (Debounce)
// Запобігає занадто частому перемальовуванню списку при кожному натисканні клавіші
function debounce(func, delay) {
    let timeoutId;
    return function (...args) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
            func.apply(this, args);
        }, delay);
    };
}

// ==========================================
// ЛОГІКА РЕНДЕРИНГУ (ВІДОБРАЖЕННЯ В DOM)
// ==========================================

// Оновлення лічильника активних завдань
function updateCounter() {
    const activeTasksCount = tasks.filter(task => !task.completed).length;
    taskCounter.textContent = activeTasksCount;
}

// Відображення профілю користувача
function renderUserInfo(user) {
    userInfoBlock.textContent = `Користувач: ${user.name} (${user.email})`;
}

// Динамічне створення HTML-елемента для одного завдання
function createTaskElement(task) {
    const li = document.createElement('li');
    li.classList.add('task-item');
    li.dataset.id = task.id; // Прив'язуємо ID до data-атрибуту

    if (task.completed) {
        li.classList.add('completed');
    }

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.completed;
    checkbox.classList.add('task-checkbox');

    const span = document.createElement('span');
    span.classList.add('task-title');
    span.textContent = task.title; // Захист від XSS-атак

    const deleteBtn = document.createElement('button');
    deleteBtn.classList.add('task-delete');
    deleteBtn.textContent = 'Видалити';

    li.append(checkbox, span, deleteBtn);
    return li;
}

// Фільтрація масиву завдань перед відображенням
function getFilteredTasks() {
    return tasks.filter(task => {
        // Перевіряємо відповідність пошуковому запиту
        const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase());
        
        // Перевіряємо відповідність кнопкам-фільтрам
        if (currentFilter === 'active') {
            return matchesSearch && !task.completed;
        } else if (currentFilter === 'completed') {
            return matchesSearch && task.completed;
        }
        return matchesSearch;
    });
}

// Головна функція рендерингу списку
function renderTasks() {
    taskList.innerHTML = ''; // Очищуємо контейнер
    const filtered = getFilteredTasks();
    
    filtered.forEach(task => {
        const taskElement = createTaskElement(task);
        taskList.append(taskElement);
    });
    
    updateCounter();
}

// ==========================================
// АСИНХРОННА ВЗАЄМОДІЯ З API (GET, POST, PATCH, DELETE)
// ==========================================

// 1. GET — Первинне завантаження через Promise.all
async function loadInitialData() {
    showLoader();
    try {
        const [todosResponse, userResponse] = await Promise.all([
            fetch('https://jsonplaceholder.typicode.com/todos?_limit=20'),
            fetch('https://jsonplaceholder.typicode.com/users/1')
        ]);

        if (!todosResponse.ok || !userResponse.ok) {
            throw new Error('Не вдалося завантажити дані з сервера.');
        }

        const [todos, user] = await Promise.all([
            todosResponse.json(),
            userResponse.json()
        ]);

        tasks = todos; // Записуємо дані у локальний стан
        renderUserInfo(user);
        renderTasks();
    } catch (error) {
        showError(error.message);
    } finally {
        hideLoader();
    }
}

// 2. POST — Створення нового завдання
taskForm.addEventListener('submit', async (e) => {
    e.preventDefault(); // Скасовуємо перезавантаження сторінки
    const title = taskInput.value.trim();
    if (!title) return;

    showLoader();
    try {
        const response = await fetch('https://jsonplaceholder.typicode.com/todos', {
            method: 'POST',
            body: JSON.stringify({
                title: title,
                completed: false,
                userId: 1
            }),
            headers: { 'Content-type': 'application/json; charset=UTF-8' }
        });

        if (!response.ok) throw new Error('Помилка при збереженні завдання.');

        const newTask = await response.json();
        
        // Оскільки сервер JSONPlaceholder завжди повертає id: 201 для нових записів,
        // згенеруємо унікальний ID локально, щоб уникнути конфліктів у DOM
        newTask.id = tasks.length > 0 ? Math.max(...tasks.map(t => t.id)) + 1 : 1;

        tasks.unshift(newTask); // Додаємо на початок масиву
        renderTasks();          // Перемальовуємо
        taskForm.reset();       // Очищуємо форму
        addTaskBtn.disabled = true; // Блокуємо кнопку знову
    } catch (error) {
        showError(error.message);
    } finally {
        hideLoader();
    }
});

// 3 та 4. ДЕЛЕГУВАННЯ ПОДІЙ (PATCH та DELETE через один обробник)
// Замість вішання слухачів на кожну кнопку, слухаємо події на всьому списку <ul>

// А) Обробка кліку на кнопку "Видалити" (DELETE)
taskList.addEventListener('click', async (e) => {
    if (e.target.classList.contains('task-delete')) {
        const li = e.target.closest('.task-item');
        const id = parseInt(li.dataset.id);

        showLoader();
        try {
            const response = await fetch(`https://jsonplaceholder.typicode.com/todos/${id}`, {
                method: 'DELETE'
            });

            if (!response.ok) throw new Error('Не вдалося видалити завдання з сервера.');

            // Видаляємо з локального стану та з DOM
            tasks = tasks.filter(t => t.id !== id);
            li.remove();
            updateCounter();
        } catch (error) {
            showError(error.message);
        } finally {
            hideLoader();
        }
    }
});

// Б) Обробка зміни чекбоксу (PATCH)
taskList.addEventListener('change', async (e) => {
    if (e.target.classList.contains('task-checkbox')) {
        const li = e.target.closest('.task-item');
        const id = parseInt(li.dataset.id);
        const task = tasks.find(t => t.id === id);
        if (!task) return;

        const newStatus = e.target.checked;
        showLoader();
        try {
            const response = await fetch(`https://jsonplaceholder.typicode.com/todos/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ completed: newStatus }),
                headers: { 'Content-type': 'application/json; charset=UTF-8' }
            });

            if (!response.ok) throw new Error('Не вдалося оновити статус на сервері.');

            // Оновлюємо стан та візуальний клас
            task.completed = newStatus;
            li.classList.toggle('completed', newStatus);
            updateCounter();
        } catch (error) {
            showError(error.message);
            e.target.checked = !newStatus; // Роллбек (повертаємо чекбокс назад у разі помилки)
        } finally {
            hideLoader();
        }
    }
});

// ==========================================
// ОБРОБНИКИ ІНШИХ ПОДІЙ КОРИСТУВАЧА
// ==========================================

// Перевірка інпуту для блокування/деблокування кнопки "Додати"
taskInput.addEventListener('input', () => {
    addTaskBtn.disabled = taskInput.value.trim() === '';
});

// Гаряча клавіша Escape для швидкого очищення інпуту введення
taskInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        taskInput.value = '';
        addTaskBtn.disabled = true;
    }
});

// Пошук тексту з використанням функції Debounce (затримка 300мс)
const handleSearch = debounce((e) => {
    searchQuery = e.target.value.trim();
    renderTasks();
}, 300);

searchInput.addEventListener('input', handleSearch);

// Перемикання вкладок фільтрації (Всі / Активні / Виконані)
filterButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        // Змінюємо активний клас на кнопках
        filterButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // Змінюємо критерій фільтрації та перемальовуємо
        currentFilter = btn.dataset.filter;
        renderTasks();
    });
});

// ==========================================
// СТАРТ ПРОЄКТУ
// ==========================================
loadInitialData();