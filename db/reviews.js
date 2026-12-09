const { getDb } = require('./db');

module.exports = {
    listByService: (serviceId) => getDb().all(
        `SELECT r.id, r.userId, r.serviceId, r.rating, r.comment, r.createdAt, r.updatedAt,
                u.name, u.surname
         FROM reviews r JOIN users u ON u.id = r.userId
         WHERE r.serviceId = ? ORDER BY r.createdAt DESC`, serviceId
    ),
    getById: (id) => getDb().get('SELECT * FROM reviews WHERE id = ?', id),
    add: async (userId, serviceId, rating, comment) => {
        const result = await getDb().run(
            'INSERT INTO reviews (userId, serviceId, rating, comment) VALUES (?, ?, ?, ?)',
            userId, serviceId, rating, comment
        );
        return getDb().get(
            `SELECT r.id, r.userId, r.serviceId, r.rating, r.comment, r.createdAt, r.updatedAt,
                    u.name, u.surname FROM reviews r JOIN users u ON u.id = r.userId WHERE r.id = ?`,
            result.lastID
        );
    },
    update: async (id, rating, comment) => {
        await getDb().run('UPDATE reviews SET rating = ?, comment = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?', rating, comment, id);
        return getDb().get(
            `SELECT r.id, r.userId, r.serviceId, r.rating, r.comment, r.createdAt, r.updatedAt,
                    u.name, u.surname FROM reviews r JOIN users u ON u.id = r.userId WHERE r.id = ?`, id
        );
    },
    remove: (id) => getDb().run('DELETE FROM reviews WHERE id = ?', id)
};
