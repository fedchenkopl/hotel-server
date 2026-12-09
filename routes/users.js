const express = require('express');
const userRouter = express.Router();
const auth = require('../middleware/auth');
const {
    getUserByLogin, addUser, getUserById,
    getUsers, editUserById, deleteUserById
} = require('../db/users');

async function currentUser(req) { return getUserById(req.userId); }
function isStaff(user) { return user?.role === 'admin' || user?.role === 'worker'; }

userRouter.get('/me', auth, async (req, res) => {
    try {
        const user = await currentUser(req);
        if (!user) return res.status(404).json({ message: 'Пользователь не найден' });
        return res.json(user);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});

userRouter.get('/', auth, async (req, res) => {
    try {
        const user = await currentUser(req);
        if (user?.role !== 'admin') return res.status(403).json({ message: 'Доступ запрещён' });
        return res.json(await getUsers());
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});

userRouter.get('/login/:login', auth, async (req, res) => {
    try {
        const requester = await currentUser(req);
        const user = await getUserByLogin(req.params.login);
        if (!user) return res.status(404).json({ message: 'Пользователь не найден' });
        if (requester?.role !== 'admin' && requester?.id !== user.id) {
            return res.status(403).json({ message: 'Доступ запрещён' });
        }
        const { password, ...safeUser } = user;
        return res.json(safeUser);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});

userRouter.get('/:id', auth, async (req, res) => {
    try {
        const requester = await currentUser(req);
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId)) return res.status(400).json({ message: 'Некорректный ID' });
        if (requester?.role !== 'admin' && requester?.id !== targetId) {
            return res.status(403).json({ message: 'Доступ запрещён' });
        }
        const user = await getUserById(targetId);
        if (!user) return res.status(404).json({ message: 'Пользователь не найден' });
        return res.json(user);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});

userRouter.post('/', async (req, res) => {
    try {
        const { login, password, name, surname, roomNumber, contact } = req.body || {};
        if (![login, password, name, surname, contact].every((value) => typeof value === 'string' && value.trim())) {
            return res.status(400).json({ message: 'Заполните логин, пароль, имя, фамилию и контакт' });
        }
        if (login.trim().length < 3 || password.length < 6) {
            return res.status(400).json({ message: 'Логин должен содержать минимум 3 символа, пароль — минимум 6' });
        }
        if (await getUserByLogin(login.trim())) {
            return res.status(409).json({ message: 'Такой логин уже зарегистрирован' });
        }
        // Роль никогда не берётся из публичного запроса регистрации.
        const newUser = await addUser(
            login.trim(), password, name.trim(), surname.trim(),
            roomNumber === '' || roomNumber == null ? null : Number(roomNumber),
            contact.trim(), 'user'
        );
        return res.status(201).json(newUser);
    } catch (error) {
        console.error('Ошибка регистрации:', error);
        if (error.code === 'SQLITE_CONSTRAINT') return res.status(409).json({ message: 'Логин уже занят' });
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});

userRouter.put('/:id', auth, async (req, res) => {
    try {
        const requester = await currentUser(req);
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId)) return res.status(400).json({ message: 'Некорректный ID' });
        if (!requester || (requester.role !== 'admin' && requester.id !== targetId)) {
            return res.status(403).json({ message: 'Недостаточно прав' });
        }
        const target = await getUserById(targetId);
        if (!target) return res.status(404).json({ message: 'Пользователь не найден' });
        const allowed = ['login', 'name', 'surname', 'roomNumber', 'contact'];
        const update = {};
        for (const key of allowed) if (req.body?.[key] !== undefined) update[key] = req.body[key];
        if (requester.role === 'admin' && ['admin', 'worker', 'user'].includes(req.body?.role)) {
            update.role = req.body.role;
        }
        const updated = await editUserById(targetId, update);
        return res.json(updated);
    } catch (error) {
        console.error(error);
        if (error.code === 'SQLITE_CONSTRAINT') return res.status(409).json({ message: 'Логин уже занят' });
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});

userRouter.delete('/:id', auth, async (req, res) => {
    try {
        const requester = await currentUser(req);
        if (requester?.role !== 'admin') return res.status(403).json({ message: 'Удалять пользователей может только администратор' });
        const targetId = Number(req.params.id);
        if (targetId === requester.id) return res.status(400).json({ message: 'Нельзя удалить собственную учётную запись администратора' });
        const { getDb } = require('../db/db');
        const bookings = await getDb().get('SELECT COUNT(*) AS count FROM userServices WHERE userid = ?', targetId);
        if (bookings.count > 0) return res.status(409).json({ message: 'Нельзя удалить пользователя: у него есть записи' });
        await getDb().run('DELETE FROM tokens WHERE userid = ?', targetId);
        await deleteUserById(targetId);
        return res.json({ ok: true });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});

module.exports = userRouter;
