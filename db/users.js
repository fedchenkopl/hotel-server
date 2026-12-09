const bcrypt = require('bcrypt');
const { getDb } = require('./db');
const TABLE_NAME = 'users';

module.exports = {
    TABLE_NAME,
    addUser: async (login, password, name, surname, roomNumber, contact, role) => {
        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await getDb().run(
            `INSERT INTO ${TABLE_NAME} (login, password, name, surname, roomNumber, contact, role) 
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            login, hashedPassword, name, surname, roomNumber, contact, role
        );
        return { id: result.lastID, login, name, surname, roomNumber, contact, role };
    },
    getUserById: async (id) => await getDb().get(`SELECT id, login, name, surname, roomNumber, contact, role FROM ${TABLE_NAME} WHERE id = ?`, id),
    getUserByLogin: async (login) => await getDb().get(`SELECT * FROM ${TABLE_NAME} WHERE login = ?`, login),
    
    // НОВАЯ ФУНКЦИЯ: Поиск по логину или контакту (телефону/почте)
    getUserByLoginOrContact: async (identifier) => {
        return await getDb().get(
            `SELECT * FROM ${TABLE_NAME} WHERE login = ? OR contact = ?`, 
            identifier, identifier
        );
    },

    getUsers: async () => await getDb().all(`SELECT id, login, name, surname, roomNumber, contact, role FROM ${TABLE_NAME}`),
    editUserById: async (id, user) => {
        await getDb().run(
            `UPDATE ${TABLE_NAME} SET login = COALESCE(?, login), name = COALESCE(?, name), surname = COALESCE(?, surname), roomNumber = COALESCE(?, roomNumber), contact = COALESCE(?, contact), role = COALESCE(?, role) WHERE id = ?`, 
            user.login, user.name, user.surname, user.roomNumber, user.contact, user.role, id
        );
        return await module.exports.getUserById(id);
    },
    deleteUserById: async (id) => await getDb().run(`DELETE FROM ${TABLE_NAME} WHERE id = ?`, id)
};