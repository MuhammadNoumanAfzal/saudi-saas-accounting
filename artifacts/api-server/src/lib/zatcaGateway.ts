import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import type {ZatcaCredential} from '@workspace/db';
export type ZatcaEnvMode='sandbox'|'simulation'|'production';
type ZatcaHttpError=Error & {statusCode?:number;details?:unknown;userMessage?:string};
export const baseUrlFor = (envMode: ZatcaEnvMode) => {
  if (envMode === "production") return process.env.ZATCA_PRODUCTION_BASE_URL || "https://gw-fatoora.zatca.gov.sa/e-invoicing/core";
  if (envMode === "sandbox") return process.env.ZATCA_SANDBOX_BASE_URL || "https://gw-fatoora.zatca.gov.sa/e-invoicing/developer-portal";
  return process.env.ZATCA_SIMULATION_BASE_URL || "https://gw-fatoora.zatca.gov.sa/e-invoicing/simulation";
};

export const joinUrl = (baseUrl: string, path: string) => `${baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;

export const encryptionKey = () => {
  const source = process.env.ZATCA_SECRET_ENCRYPTION_KEY;
  if (!source) {
    const error = new Error("ZATCA encryption key is missing") as ZatcaHttpError;
    error.statusCode = 503;
    error.userMessage = "ZATCA secure storage is not configured. Add ZATCA_SECRET_ENCRYPTION_KEY before onboarding.";
    throw error;
  }
  return createHash("sha256").update(source).digest();
};

export const encryptSecret = (plainText?: string | null) => {
  if (!plainText) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${authTag.toString("base64")}.${encrypted.toString("base64")}`;
};

export const decryptSecret = (cipherText?: string | null) => {
  if (!cipherText) return null;
  const [ivText, tagText, encryptedText] = cipherText.split(".");
  if (!ivText || !tagText || !encryptedText) throw new Error("Invalid encrypted ZATCA secret format");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64"));
  decipher.setAuthTag(Buffer.from(tagText, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedText, "base64")), decipher.final()]).toString("utf8");
};

const basicAuth = (credential: ZatcaCredential) => {
  const token = decryptSecret(credential.binarySecurityTokenEncrypted);
  const secret = decryptSecret(credential.secretEncrypted);
  if (!token || !secret) {
    const error = new Error("ZATCA credential is incomplete") as ZatcaHttpError;
    error.statusCode = 409;
    error.userMessage = "The selected ZATCA credential is incomplete. Re-onboard the device and try again.";
    throw error;
  }
  return `Basic ${Buffer.from(`${token}:${secret}`).toString("base64")}`;
};

export async function zatcaRequest(input: {
  envMode: ZatcaEnvMode;
  path: string;
  method?: string;
  body?: Record<string, unknown>;
  headers?: Record<string, string>;
  authCredential?: ZatcaCredential;
  rawResponse?: boolean;
}) {
  const controller = new AbortController();
  const configured = Number(process.env.ZATCA_HTTP_TIMEOUT_MS || 30000);
  const timeout = setTimeout(() => controller.abort(), Number.isFinite(configured) ? Math.max(1000,Math.min(60000,configured)) : 30000);
  const endpoint = joinUrl(baseUrlFor(input.envMode), input.path);

  try {
    const response = await fetch(endpoint, {
      method: input.method || "POST",
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        "Accept-Version": "V2",
        "Accept-Language": "en",
        "Content-Type": "application/json",
        ...(input.authCredential ? { Authorization: basicAuth(input.authCredential) } : {}),
        ...(input.headers || {}),
      },
      body: input.body ? JSON.stringify(input.body) : undefined,
    });

    const chunks: Uint8Array[] = []; let size=0;
    const reader=response.body?.getReader();
    if(reader)while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;
      if(size>4*1024*1024){await reader.cancel();throw new Error('Gateway response exceeds the safe size limit.');}chunks.push(chunk.value);}
    const responseText = Buffer.concat(chunks).toString('utf8');
    let data: any = responseText;
    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      data = { raw: responseText };
    }

    if (!response.ok && !input.rawResponse) {
      const error = new Error(data?.message || data?.error || `ZATCA gateway rejected the request with HTTP ${response.status}`) as ZatcaHttpError;
      error.statusCode = response.status;
      error.details = data;
      error.userMessage = "ZATCA gateway rejected the request. Check the OTP, CSID, invoice hash, UUID, and signed XML payload.";
      throw error;
    }

    return { endpoint, httpStatus: response.status, data, retryAfter:response.headers.get('retry-after') };
  } catch (error: any) {
    if (error.name === "AbortError") {
      const timeoutError = new Error("ZATCA request timed out") as ZatcaHttpError;
      timeoutError.statusCode = 504;
      timeoutError.userMessage = "ZATCA gateway did not respond in time. Please retry after a moment.";
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
