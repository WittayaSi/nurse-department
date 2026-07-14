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

async function run() {
    const uri = process.env.DATABASE_URL_APP || 'mysql://root:password@127.0.0.1:3306/app';
    console.log('Connecting to:', uri);
    const conn = await mysql.createConnection(uri);

    // Create login_otps table
    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS login_otps (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(255) NOT NULL,
            otp_code VARCHAR(6) NOT NULL,
            expires_at TIMESTAMP NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    await conn.query(createTableQuery);
    console.log('Table login_otps created successfully or already existed.');

    const [rows] = await conn.query('SHOW TABLES');
    console.log('New table list:', rows);

    await conn.end();
}

run().catch(console.error);
