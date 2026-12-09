// Запускать вручную только для локальной демонстрации: node server/seed.js
const { initDb } = require('./db/db');
const { addUser, getUserByLogin } = require('./db/users');

async function seed() {
    await initDb();
    const demoUsers = [
        { login: 'admin', password: 'admin', name: 'Админ', surname: 'Админов', roomNumber: 1, contact: 'admin@example.local', role: 'admin' },
        { login: 'user', password: 'user', name: 'Иван', surname: 'Иванов', roomNumber: 101, contact: 'user@example.local', role: 'user' },
        { login: 'worker', password: 'worker', name: 'Пётр', surname: 'Сотрудников', roomNumber: 0, contact: 'worker@example.local', role: 'worker' }
    ];

    for (const user of demoUsers) {
        if (await getUserByLogin(user.login)) {
            console.log(`Пользователь ${user.login} уже существует — пропуск.`);
            continue;
        }
        await addUser(user.login, user.password, user.name, user.surname, user.roomNumber, user.contact, user.role);
        console.log(`Создан демонстрационный пользователь: ${user.login}`);
    }
    console.log('Демонстрационные данные добавлены. Перед публикацией удалите эти аккаунты или смените пароли.');
    process.exit(0);
}

seed().catch((error) => {
    console.error('Ошибка заполнения базы:', error);
    process.exit(1);
});
