const fs = require('fs');
const path = require('path');

const logDir = path.resolve(__dirname, '../logs');
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

function write(level, message, meta = {}) {
    const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...meta }) + '\n';
    const target = level === 'error' ? 'error.log' : 'app.log';
    fs.appendFile(path.join(logDir, target), line, (error) => {
        if (error) process.stderr.write(`Не удалось записать лог: ${error.message}\n`);
    });
    const output = level === 'error' ? process.stderr : process.stdout;
    output.write(line);
}

module.exports = {
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
    request(req, res, next) {
        const started = Date.now();
        res.on('finish', () => write(res.statusCode >= 500 ? 'error' : 'info', 'HTTP request', {
            method: req.method, path: req.originalUrl, status: res.statusCode,
            durationMs: Date.now() - started, ip: req.ip
        }));
        next();
    }
};
