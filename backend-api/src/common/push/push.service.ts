import { Injectable } from "@nestjs/common";
import { createSign } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class PushService {
  private cachedToken: { value: string; expiresAt: number } | null = null;
  constructor(private readonly prisma: PrismaService) {}
  private b64(value: string) { return Buffer.from(value).toString("base64url"); }

  private async accessToken(): Promise<string | null> {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (!projectId || !clientEmail || !privateKey) return null;
    if (this.cachedToken && this.cachedToken.expiresAt > Date.now() + 60_000) return this.cachedToken.value;
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${this.b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${this.b64(JSON.stringify({ iss: clientEmail, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
    const signer = createSign("RSA-SHA256"); signer.update(unsigned);
    const assertion = `${unsigned}.${signer.sign(privateKey, "base64url")}`;
    const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }) });
    if (!response.ok) throw new Error(`FCM OAuth failed (${response.status})`);
    const data = await response.json() as { access_token: string; expires_in?: number };
    this.cachedToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
    return data.access_token;
  }

  async sendToUser(userId: string, title: string, body: string, data: Record<string, string> = {}) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    let token: string | null;
    try { token = await this.accessToken(); } catch (_) { return { configured: true, sent: 0, failed: true }; }
    if (!projectId || !token) return { configured: false, sent: 0 };
    const devices = await this.prisma.pushDeviceToken.findMany({ where: { userId }, select: { id: true, token: true } });
    let sent = 0;
    for (const device of devices) {
      try {
        const response = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ message: { token: device.token, notification: { title, body }, data } }) });
        if (response.ok) sent++;
        else if (response.status === 404 || response.status === 400) await this.prisma.pushDeviceToken.deleteMany({ where: { id: device.id } });
      } catch (_) { /* Push delivery is best-effort; the in-app notice remains persisted. */ }
    }
    return { configured: true, sent };
  }
}
