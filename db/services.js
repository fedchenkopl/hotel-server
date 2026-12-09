const { getDb } = require('./db');
const TABLE_NAME = 'services';

module.exports = {
    TABLE_NAME,
    addService: async (services, price, image = null, duration = 60) => {
        const result = await getDb().run(
            `INSERT INTO ${TABLE_NAME} (services, price, image, duration) VALUES (?, ?, ?, ?)`,
            services, price, image, duration
        );
        return { id: result.lastID, services, price, image, duration };
    },
    getServiceById: async (id) => getDb().get(`SELECT * FROM ${TABLE_NAME} WHERE id = ?`, id),
    getServices: async () => getDb().all(`SELECT * FROM ${TABLE_NAME} ORDER BY id DESC`),
    editServiceById: async (id, services, price, duration, image) => {
        const current = await getDb().get(`SELECT * FROM ${TABLE_NAME} WHERE id = ?`, id);
        if (!current) return null;
        const nextImage = image === undefined ? current.image : image;
        await getDb().run(
            `UPDATE ${TABLE_NAME} SET services = ?, price = ?, duration = ?, image = ? WHERE id = ?`,
            services, price, duration, nextImage, id
        );
        return getDb().get(`SELECT * FROM ${TABLE_NAME} WHERE id = ?`, id);
    },
    deleteServiceById: async (id) => getDb().run(`DELETE FROM ${TABLE_NAME} WHERE id = ?`, id)
};
