const express = require('express');
const usersServiceRouter = express.Router();
const auth = require('../middleware/auth');
const { getUserById } = require('../db/users');
const { getDb } = require('../db/db');
const {
    addUserService, getUserServices, deleteUserService,
    getAllUserServices, completeUserService, checkSlotAvailability
} = require('../db/userServices');

async function getRequester(req) { return getUserById(req.userId); }
function isStaff(user) { return user?.role === 'admin' || user?.role === 'worker'; }

usersServiceRouter.get('/all', auth, async (req, res) => {
    try {
        if (!isStaff(await getRequester(req))) return res.status(403).json({ message: 'Доступ запрещён' });
        return res.json(await getAllUserServices());
    } catch (error) { console.error(error); return res.status(500).json({ message: 'Ошибка сервера' }); }
});

usersServiceRouter.get('/', auth, async (req, res) => {
    try { return res.json(await getUserServices(req.userId)); }
    catch (error) { console.error(error); return res.status(500).json({ message: 'Ошибка сервера' }); }
});

usersServiceRouter.post('/', auth, async (req, res) => {
    const db = getDb();
    let transactionStarted = false;
    try {
        const requester = await getRequester(req);
        if (requester?.role !== 'user') return res.status(403).json({ message: 'Записываться на услуги может клиент' });
        const { serviceId, servingTime, date } = req.body || {};
        if (!Number.isInteger(Number(serviceId)) || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^\d{2}:\d{2}$/.test(servingTime || '')) {
            return res.status(400).json({ message: 'Укажите корректные услугу, дату и время' });
        }
        const [year, month, day] = date.split('-').map(Number);
        const parsedDate = new Date(year, month - 1, day);
        if (parsedDate.getFullYear() !== year || parsedDate.getMonth() !== month - 1 || parsedDate.getDate() !== day) {
            return res.status(400).json({ message: 'Некорректная дата' });
        }
        const [hours, minutes] = servingTime.split(':').map(Number);
        if (hours > 23 || minutes > 59) return res.status(400).json({ message: 'Некорректное время' });
        const bookingDate = new Date(year, month - 1, day, hours, minutes);
        const service = await db.get('SELECT duration FROM services WHERE id = ?', Number(serviceId));
        if (!service) return res.status(404).json({ message: 'Услуга не найдена' });
        const startMinutes = hours * 60 + minutes;
        if (startMinutes < 9 * 60 || startMinutes + Number(service.duration || 60) > 20 * 60) {
            return res.status(400).json({ message: 'Услуга должна полностью проходить в промежутке с 09:00 до 20:00' });
        }
        if (bookingDate <= new Date()) return res.status(400).json({ message: 'Нельзя записаться на прошедшее время' });

        await db.exec('BEGIN IMMEDIATE');
        transactionStarted = true;
        const isAvailable = await checkSlotAvailability(Number(serviceId), date, servingTime);
        if (!isAvailable) {
            await db.exec('ROLLBACK');
            transactionStarted = false;
            return res.status(409).json({ message: 'Это время занято. Выберите другое время.' });
        }
        const created = await addUserService(req.userId, Number(serviceId), servingTime, date);
        await db.exec('COMMIT');
        transactionStarted = false;
        return res.status(201).json(created);
    } catch (error) {
        if (transactionStarted) await db.exec('ROLLBACK').catch(() => {});
        console.error(error);
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});

usersServiceRouter.put('/complete/:userid/:serviceId/:date/:servingTime', auth, async (req, res) => {
    try {
        if (!isStaff(await getRequester(req))) return res.status(403).json({ message: 'Доступ запрещён' });
        await completeUserService(req.params.userid, req.params.serviceId, req.params.date, req.params.servingTime);
        return res.json({ ok: true });
    } catch (error) { console.error(error); return res.status(500).json({ message: 'Ошибка сервера' }); }
});

usersServiceRouter.delete('/:serviceId/:date/:servingTime', auth, async (req, res) => {
    try {
        const requester = await getRequester(req);
        if (requester?.role !== 'user') return res.status(403).json({ message: 'Недостаточно прав' });
        await deleteUserService(req.userId, req.params.serviceId, req.params.date, req.params.servingTime);
        return res.json({ ok: true });
    } catch (error) { console.error(error); return res.status(500).json({ message: 'Ошибка сервера' }); }
});
module.exports = usersServiceRouter;
