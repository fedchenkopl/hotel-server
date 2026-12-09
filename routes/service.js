const express = require('express');
const serviceRouter = express.Router();
const auth = require('../middleware/auth');
const { getUserById } = require('../db/users');
const { addService, getServiceById, getServices, editServiceById, deleteServiceById } = require('../db/services');

async function requireAdmin(req, res) {
    const user = await getUserById(req.userId);
    if (user?.role !== 'admin') {
        res.status(403).json({ message: 'Управлять услугами может только администратор' });
        return false;
    }
    return true;
}

serviceRouter.get('/', async (req, res) => {
    try { return res.json(await getServices()); }
    catch (error) { console.error(error); return res.status(500).json({ message: 'Ошибка сервера' }); }
});
serviceRouter.get('/:id', async (req, res) => {
    try {
        const service = await getServiceById(req.params.id);
        if (!service) return res.status(404).json({ message: 'Услуга не найдена' });
        return res.json(service);
    } catch (error) { console.error(error); return res.status(500).json({ message: 'Ошибка сервера' }); }
});
serviceRouter.post('/', auth, async (req, res) => {
    try {
        if (!(await requireAdmin(req, res))) return;
        const { services, price, image = null, duration = 60 } = req.body || {};
        if (typeof services !== 'string' || !services.trim() || !Number.isFinite(Number(price)) || Number(price) < 0 || !Number.isInteger(Number(duration)) || Number(duration) < 1) {
            return res.status(400).json({ message: 'Проверьте название, цену и длительность услуги' });
        }
        if (image !== null && (typeof image !== 'string' || !image.startsWith('data:image/'))) {
            return res.status(400).json({ message: 'Изображение должно быть в формате data:image' });
        }
        const created = await addService(services.trim(), Number(price), image, Number(duration));
        return res.status(201).json(created);
    } catch (error) { console.error(error); return res.status(500).json({ message: 'Ошибка сервера' }); }
});
serviceRouter.put('/:id', auth, async (req, res) => {
    try {
        if (!(await requireAdmin(req, res))) return;
        const { services, price, duration, image } = req.body || {};
        if (typeof services !== 'string' || !services.trim() || !Number.isFinite(Number(price)) || Number(price) < 0 || !Number.isInteger(Number(duration)) || Number(duration) < 1) {
            return res.status(400).json({ message: 'Проверьте название, цену и длительность услуги' });
        }
        if (image !== undefined && image !== null && (typeof image !== 'string' || !image.startsWith('data:image/'))) {
            return res.status(400).json({ message: 'Изображение должно быть в формате data:image' });
        }
        const updated = await editServiceById(req.params.id, services.trim(), Number(price), Number(duration), image);
        if (!updated) return res.status(404).json({ message: 'Услуга не найдена' });
        return res.json(updated);
    } catch (error) { console.error(error); return res.status(500).json({ message: 'Ошибка сервера' }); }
});
serviceRouter.delete('/:id', auth, async (req, res) => {
    try {
        if (!(await requireAdmin(req, res))) return;
        const existing = await getServiceById(req.params.id);
        if (!existing) return res.status(404).json({ message: 'Услуга не найдена' });
        const { getDb } = require('../db/db');
        const bookings = await getDb().get('SELECT COUNT(*) AS count FROM userServices WHERE serviceId = ?', req.params.id);
        if (bookings.count > 0) return res.status(409).json({ message: 'Нельзя удалить услугу: по ней уже есть записи' });
        await deleteServiceById(req.params.id);
        return res.json({ ok: true });
    } catch (error) { console.error(error); return res.status(500).json({ message: 'Ошибка сервера' }); }
});
module.exports = serviceRouter;
