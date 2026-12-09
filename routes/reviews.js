const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getUserById } = require('../db/users');
const { getDb } = require('../db/db');
const reviews = require('../db/reviews');
const { isValidReview } = require('../utils/bookingRules');

router.get('/:serviceId', async (req, res) => {
    try {
        const serviceId = Number(req.params.serviceId);
        if (!Number.isInteger(serviceId) || serviceId < 1) return res.status(400).json({ message: 'Некорректная услуга' });
        return res.json(await reviews.listByService(serviceId));
    } catch (error) {
        require('../utils/logger').error('Не удалось получить отзывы', { error: error.message });
        return res.status(500).json({ message: 'Не удалось загрузить отзывы' });
    }
});

router.post('/:serviceId', auth, async (req, res) => {
    try {
        const user = await getUserById(req.userId);
        if (!user || user.role !== 'user') return res.status(403).json({ message: 'Оставлять отзывы могут только клиенты' });
        const serviceId = Number(req.params.serviceId);
        const rating = Number(req.body?.rating);
        const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
        if (!Number.isInteger(serviceId) || serviceId < 1 || !isValidReview(rating, comment)) {
            return res.status(400).json({ message: 'Укажите оценку от 1 до 5 и комментарий от 3 до 1500 символов' });
        }
        const completed = await getDb().get(
            'SELECT id FROM userServices WHERE userid = ? AND serviceId = ? AND completed = 1 LIMIT 1',
            req.userId, serviceId
        );
        if (!completed) return res.status(403).json({ message: 'Оставить отзыв можно после посещения услуги' });
        const existing = await getDb().get('SELECT id FROM reviews WHERE userId = ? AND serviceId = ?', req.userId, serviceId);
        if (existing) return res.status(409).json({ message: 'Вы уже оставляли отзыв на эту услугу' });
        return res.status(201).json(await reviews.add(req.userId, serviceId, rating, comment));
    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT') return res.status(409).json({ message: 'Отзыв уже существует' });
        require('../utils/logger').error('Не удалось сохранить отзыв', { error: error.message });
        return res.status(500).json({ message: 'Не удалось сохранить отзыв' });
    }
});

router.put('/:id', auth, async (req, res) => {
    try {
        const review = await reviews.getById(Number(req.params.id));
        if (!review) return res.status(404).json({ message: 'Отзыв не найден' });
        const user = await getUserById(req.userId);
        if (review.userId !== req.userId && user?.role !== 'admin') return res.status(403).json({ message: 'Нет прав для изменения отзыва' });
        const rating = Number(req.body?.rating);
        const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
        if (!isValidReview(rating, comment)) {
            return res.status(400).json({ message: 'Проверьте оценку и текст отзыва' });
        }
        return res.json(await reviews.update(review.id, rating, comment));
    } catch (error) {
        require('../utils/logger').error('Не удалось изменить отзыв', { error: error.message });
        return res.status(500).json({ message: 'Не удалось изменить отзыв' });
    }
});

router.delete('/:id', auth, async (req, res) => {
    try {
        const review = await reviews.getById(Number(req.params.id));
        if (!review) return res.status(404).json({ message: 'Отзыв не найден' });
        const user = await getUserById(req.userId);
        if (review.userId !== req.userId && user?.role !== 'admin') return res.status(403).json({ message: 'Нет прав для удаления отзыва' });
        await reviews.remove(review.id);
        return res.json({ ok: true });
    } catch (error) {
        require('../utils/logger').error('Не удалось удалить отзыв', { error: error.message });
        return res.status(500).json({ message: 'Не удалось удалить отзыв' });
    }
});

module.exports = router;
