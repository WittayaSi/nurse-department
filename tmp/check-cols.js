const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

// Basic env parser for .env.local
const envFile = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf-8');
const env = {};
envFile.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const parts = trimmed.split('=');
    const key = parts[0].trim();
    const val = parts.slice(1).join('=').trim();
    env[key] = val;
});

async function test() {
    const uri = env.DATABASE_URL_HOSOFFICE || 'mysql://root:password@127.0.0.1:3306/hosoffice';
    console.log("Connecting to:", uri);
    const connection = await mysql.createConnection(uri);
    try {
        const [rows] = await connection.query('DESCRIBE hr_person');
        console.log("Columns of hr_person:", JSON.stringify(rows, null, 2));
    } catch (err) {
        console.error("Error:", err);
    } finally {
        await connection.end();
    }
}
test();
