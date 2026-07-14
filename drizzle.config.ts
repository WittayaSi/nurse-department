import { defineConfig } from 'drizzle-kit';
import fs from 'fs';
import path from 'path';

// Parse .env.local manually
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
} catch (e: any) {
    console.error('Error loading .env.local in drizzle.config:', e.message);
}

export default defineConfig({
    schema: './src/db/schema.ts',
    out: './drizzle',
    dialect: 'mysql',
    dbCredentials: {
        url: process.env.DATABASE_URL_APP || process.env.DATABASE_URL || 'mysql://root:123456@127.0.0.1:3306/nurse_department',
    },
});
