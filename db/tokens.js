const crypto = require('crypto');
const { getDb } = require('./db');
const TABLE_NAME = 'tokens';
const EXPIRES_IN = 24 * 60 * 60 * 1000; // 24 часа

module.exports = {
    TABLE_NAME,
    getUserIdByToken: async (token) => {
        if (!token) return null;
        const result = await getDb().get(`SELECT * FROM ${TABLE_NAME} WHERE token = ?`, token);
        if (!result) return null;
        if (Date.now() > result.expiresAt) {
            await getDb().run(`DELETE FROM ${TABLE_NAME} WHERE token = ?`, token);
            return null;
        }
        return result.userid;
    },
    deleteByToken: async (token) => await getDb().run(`DELETE FROM ${TABLE_NAME} WHERE token = ?`, token),
    addToken: async (userId) => {
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = Date.now() + EXPIRES_IN;
        const tokenRow = await getDb().get(`SELECT * FROM ${TABLE_NAME} WHERE userid = ?`, userId);
        if (tokenRow) {
            await getDb().run(`UPDATE ${TABLE_NAME} SET token = ?, expiresAt = ? WHERE userid = ?`, token, expiresAt, userId);
        } else {
            await getDb().run(`INSERT INTO ${TABLE_NAME} (token, userid, expiresAt) VALUES (?, ?, ?)`, token, userId, expiresAt);
        }
        return token;
    },
};