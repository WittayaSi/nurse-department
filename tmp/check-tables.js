const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

// load env
try {
    const envPath = path.join(process.cwd(), '.env.local');
    if (fs.existsSync(envPath)) {
        const envContent = fs.readFileSync(envPath, 'utf8');
        envContent.split('\n').forEach(line => {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#')) {
                const [key, ...values] = trimmed.split('=');
                if (key) {
                    process.env[key.trim()] = values.join('=').trim();
                }
            }
        });
    }
} catch (e) {
    console.error(e);
}

async function check() {
    const uri = process.env.DATABASE_URL_APP || 'mysql://root:password@127.0.0.1:3306/app';
    console.log('Connecting to:', uri);
    const conn = await mysql.createConnection(uri);
    const [rows] = await conn.query('SHOW TABLES');
    console.log('Tables:', rows);
    await conn.end();
}

check().catch(console.error);
