const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const cookies = require('cookie-parser');
const { initDb, getDb } = require('./db/db');
const { addUser, getUserByLogin } = require('./db/users');
const authRouter = require('./routes/auth');
const userRouter = require('./routes/users');
const serviceRouter = require('./routes/service');
const usersServiceRouter = require('./routes/usersService');
const reviewsRouter = require('./routes/reviews');
const logger = require('./utils/logger');

const app = express();
const port = process.env.PORT || 3001;
app.use(express.json({ limit: '15mb' }));
app.use(cookies());
app.use(logger.request);

// РАЗРЕШАЕМ ЗАПРОСЫ ОТОВСЮДУ (идеально для Electron, Vite и Android)
app.use(cors({
    origin: true, 
    credentials: true
}));

const frontendDist = path.resolve(__dirname, '../frontend/dist');
const hasFrontendBuild = fs.existsSync(path.join(frontendDist, 'index.html'));
if (hasFrontendBuild) app.use(express.static(frontendDist));

app.use('/auth', authRouter);
app.use('/user', userRouter);
app.use('/service', serviceRouter);
app.use('/usersservice', usersServiceRouter);
app.use('/reviews', reviewsRouter);

app.get(/^\/(?!auth(?:\/|$)|user(?:\/|$)|service(?:\/|$)|usersservice(?:\/|$)|reviews(?:\/|$)).*/, (req, res, next) => {
    if (hasFrontendBuild) return res.sendFile(path.join(frontendDist, 'index.html'));
    return next();
});

app.get('/', (req, res) => res.json({ message: 'API сервера работает. Соберите frontend, чтобы открыть интерфейс.' }));

(async () => {
    try {
        await initDb();
        const db = getDb();
        
        const testUsers = [
            {
                login: 'admin',
                password: 'admin',
                name: 'Админ',
                surname: 'Админов',
                roomNumber: 1,
                contact: 'admin@example.local',
                role: 'admin'
            },
            {
                login: 'worker',
                password: 'worker',
                name: 'Пётр',
                surname: 'Сотрудников',
                roomNumber: 0,
                contact: 'worker@example.local',
                role: 'worker'
            },
            {
                login: 'user',
                password: 'user',
                name: 'Иван',
                surname: 'Иванов',
                roomNumber: 101,
                contact: 'user@example.local',
                role: 'user'
            }
        ];

        // Создаём тестовых пользователей, если их ещё нет
        for (const user of testUsers) {
            const existingUser = await getUserByLogin(user.login);

            if (!existingUser) {
                await addUser(
                    user.login,
                    user.password,
                    user.name,
                    user.surname,
                    user.roomNumber,
                    user.contact,
                    user.role
                );
                logger.info('Создан тестовый пользователь', { login: user.login, role: user.role });
            } else {
                logger.info('Тестовый пользователь уже существует', { login: user.login });
            }
        }

        const servicesCount = await db.get('SELECT COUNT(*) AS count FROM services');
        if (servicesCount.count === 0) {
            const samples = [
                ['Русская баня на дровах', 2500, 120],
                ['Спа-программа для лица', 4000, 60],
                ['Массаж спины', 3000, 45],
                ['Финская сауна', 1500, 90],
                ['Джакузи с шампанским', 5000, 60]
            ];
            for (const [name, price, duration] of samples) {
                await db.run('INSERT INTO services (services, price, image, duration) VALUES (?, ?, NULL, ?)', name, price, duration);
            }
        }
        app.listen(port, '0.0.0.0', () => logger.info('Сервер запущен', { port }));
    } catch (error) {
        logger.error('Не удалось запустить сервер', { error: error.message, stack: error.stack });
        process.exit(1);
    }
})();