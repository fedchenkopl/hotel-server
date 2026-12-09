const express = require('express');
const bcrypt = require('bcrypt');
const authRouter = express.Router();
const { getUserByLoginOrContact } = require('../db/users');
const { addToken, deleteByToken } = require('../db/tokens');
const logger = require('../utils/logger');

const COOKIE_NAME = 'token';
const COOKIE_MAX_AGE = 24 * 60 * 60 * 1000;
const isProduction = process.env.NODE_ENV === 'production';
const cookieOptions = {
    maxAge: COOKIE_MAX_AGE,
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction
};
const clearCookieOptions = {
    httpOnly: true,
    sameSite: cookieOptions.sameSite,
    secure: cookieOptions.secure
};

authRouter.post('/', async (req, res) => {
    try {
        const { login, password } = req.body || {};
        if (typeof login !== 'string' || typeof password !== 'string' || !login.trim() || !password) {
            return res.status(400).json({ message: 'Введите логин и пароль' });
        }
        const user = await getUserByLoginOrContact(login.trim());
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ message: 'Неверный логин или пароль' });
        }
        const token = await addToken(user.id);
        res.cookie(COOKIE_NAME, token, cookieOptions);
        logger.info('Успешная авторизация', { userId: user.id, role: user.role });
        return res.status(200).json({ ok: true });
    } catch (error) {
        logger.error('Ошибка авторизации', { error: error.message });
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});

authRouter.delete('/', async (req, res) => {
    try {
        if (req.cookies?.token) await deleteByToken(req.cookies.token);
        logger.info('Выход пользователя');
        res.clearCookie(COOKIE_NAME, clearCookieOptions);
        return res.status(200).json({ ok: true });
    } catch (error) {
        logger.error('Ошибка выхода', { error: error.message });
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});
module.exports = authRouter;
