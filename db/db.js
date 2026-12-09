const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

let db;

async function hasColumn(table, column) {
    const columns = await db.all(`PRAGMA table_info(${table})`);
    return columns.some((item) => item.name === column);
}

const initDb = async () => {
    if (!db) {
        const dbPath = process.env.RAILWAY_VOLUME_MOUNT_PATH
            ? `${process.env.RAILWAY_VOLUME_MOUNT_PATH}/database.db`
            : (process.env.DB_PATH || 'database.db');
        db = await open({ filename: dbPath, driver: sqlite3.Database });
    }

    // SQLite не включает внешние ключи автоматически.
    await db.exec('PRAGMA foreign_keys = ON');

    await db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            login TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            name TEXT NOT NULL,
            surname TEXT NOT NULL,
            roomNumber INTEGER,
            contact TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user'
        )`);

    await db.exec(`
        CREATE TABLE IF NOT EXISTS tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            userid INTEGER NOT NULL UNIQUE,
            token TEXT NOT NULL UNIQUE,
            expiresAt INTEGER NOT NULL,
            FOREIGN KEY (userid) REFERENCES users(id) ON DELETE CASCADE
        )`);

    await db.exec(`
        CREATE TABLE IF NOT EXISTS services (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            services TEXT NOT NULL,
            price INTEGER NOT NULL,
            image TEXT,
            duration INTEGER NOT NULL DEFAULT 60
        )`);

    await db.exec(`
        CREATE TABLE IF NOT EXISTS userServices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            userid INTEGER NOT NULL,
            serviceId INTEGER NOT NULL,
            servingTime TEXT NOT NULL,
            date TEXT NOT NULL,
            completed INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (userid) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (serviceId) REFERENCES services(id) ON DELETE CASCADE
        )`);

    await db.exec(`
        CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            userId INTEGER NOT NULL,
            serviceId INTEGER NOT NULL,
            rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
            comment TEXT NOT NULL,
            createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updatedAt TEXT,
            UNIQUE(userId, serviceId),
            FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (serviceId) REFERENCES services(id) ON DELETE CASCADE
        )`);
    await db.exec('CREATE INDEX IF NOT EXISTS idx_reviews_service ON reviews(serviceId, createdAt DESC)');

    // Мягкая миграция старой базы: добавляем duration, если колонка отсутствует.
    if (!(await hasColumn('services', 'duration'))) {
        await db.exec('ALTER TABLE services ADD COLUMN duration INTEGER NOT NULL DEFAULT 60');
    }

    // Индексы ускоряют поиск записей и не допускают повтор одной и той же записи.
    await db.exec(`
        CREATE INDEX IF NOT EXISTS idx_userServices_date_service
        ON userServices(date, serviceId);
        CREATE INDEX IF NOT EXISTS idx_userServices_user
        ON userServices(userid);
    `);
};

const getDb = () => db;
module.exports = { initDb, getDb };
