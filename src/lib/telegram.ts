/**
 * ยิงข้อความเป็น HTML ไปยัง Telegram Chat ID ผ่าน Telegram Bot Token
 * @param botToken โทเค็นของบอต (เช่น 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ)
 * @param chatId ไอดีแชตของผู้รับ (ตัวเลข หรือ ID บอตผู้รับ เช่น 987654321)
 * @param text ข้อความรูปแบบ HTML
 */
export async function sendTelegramMessage(botToken: string, chatId: string, text: string): Promise<boolean> {
    if (!botToken || !chatId) {
        console.warn('[Telegram Alert] Missing botToken or chatId. Skip sending message.');
        return false;
    }

    try {
        const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: chatId,
                text: text,
                parse_mode: 'HTML'
            })
        });

        if (!response.ok) {
            const err = await response.text();
            console.error(`[Telegram Alert] Failed to send: status=${response.status}`, err);
            return false;
        }

        return true;
    } catch (e) {
        console.error('[Telegram Alert] Exception thrown:', e);
        return false;
    }
}
