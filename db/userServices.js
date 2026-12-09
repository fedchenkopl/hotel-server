const { getDb } = require('./db');
const TABLE_NAME = 'userServices';
const SERVICES_TABLE = 'services';

const { hasTimeOverlap } = require('../utils/bookingRules');

module.exports = {
    TABLE_NAME,
    addUserService: async (userid, serviceId, servingTime, date) => {
        const result = await getDb().run(
            `INSERT INTO ${TABLE_NAME} (userid, serviceId, servingTime, date) VALUES (?, ?, ?, ?)`,
            userid, serviceId, servingTime, date
        );
        return { id: result.lastID, userid, serviceId, servingTime, date };
    },
    getUserServices: async (userid) => getDb().all(
        `SELECT us.id, us.userid, us.servingTime, us.date, us.completed,
                s.id as serviceId, s.services, s.price, s.duration, s.image
         FROM ${TABLE_NAME} us JOIN ${SERVICES_TABLE} s ON us.serviceId = s.id
         WHERE us.userid = ? ORDER BY us.date, us.servingTime`, userid
    ),
    deleteUserService: async (userid, serviceId, date, servingTime) => getDb().run(
        `DELETE FROM ${TABLE_NAME} WHERE userid = ? AND serviceId = ? AND date = ? AND servingTime = ?`,
        userid, serviceId, date, servingTime
    ),
    getAllUserServices: async () => getDb().all(
        `SELECT us.id, us.userid, u.name, u.surname, us.servingTime, us.date, us.completed,
                s.id as serviceId, s.services, s.price, s.duration
         FROM ${TABLE_NAME} us
         JOIN ${SERVICES_TABLE} s ON us.serviceId = s.id
         JOIN users u ON us.userid = u.id
         ORDER BY us.date, us.servingTime`
    ),
    completeUserService: async (userid, serviceId, date, servingTime) => getDb().run(
        `UPDATE ${TABLE_NAME} SET completed = 1 WHERE userid = ? AND serviceId = ? AND date = ? AND servingTime = ?`,
        userid, serviceId, date, servingTime
    ),
    checkSlotAvailability: async (serviceId, date, servingTime) => {
        const db = getDb();
        const service = await db.get(`SELECT duration FROM services WHERE id = ?`, serviceId);
        if (!service) return false;
        const bookings = await db.all(
            `SELECT us.servingTime, s.duration
             FROM ${TABLE_NAME} us
             JOIN ${SERVICES_TABLE} s ON s.id = us.serviceId
             WHERE us.serviceId = ? AND us.date = ?`, serviceId, date
        );
        return !hasTimeOverlap(servingTime, Math.max(1, Number(service.duration) || 60), bookings);
    }
};
