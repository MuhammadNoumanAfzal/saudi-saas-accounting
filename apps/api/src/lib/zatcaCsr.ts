import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ZatcaEnvMode } from "./zatcaGateway";

export interface GeneratedZatcaCsr {
  csrBase64: string;
  csrPem: string;
  privateKeyPem: string;
  commonName: string;
  serialNumber: string;
  templateName: string;
}

function sanitizeDnValue(value: string, fallback: string, maxLen = 64): string {
  const cleaned = String(value || "")
    .replace(/[\r\n=#\\,+"<>;/]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

export function generateZatcaCsr(input: {
  envMode: ZatcaEnvMode;
  vatNumber: string;
  companyName: string;
  organizationId: string;
  city?: string;
}): GeneratedZatcaCsr {
  const vat = String(input.vatNumber || "").replace(/\D/g, "");
  if (!/^3\d{13}3$/.test(vat)) {
    throw new Error("A valid 15-digit Saudi VAT number (starting and ending with 3) is required to generate a ZATCA CSR.");
  }

  const templateName =
    input.envMode === "production"
      ? "ZATCA-Code-Signing"
      : input.envMode === "simulation"
        ? "PREZATCA-Code-Signing"
        : "TSTZATCA-Code-Signing";

  const orgName = sanitizeDnValue(input.companyName, "KB Daftar Organization", 64);
  const orgUnit = sanitizeDnValue("Main Branch", "Main Branch", 64);
  const commonName = sanitizeDnValue(`KBDaftar-${vat}`, `KBDaftar-${vat}`, 64);
  const serialNumber = `1-KBDaftar|2-2.0|3-${randomUUID()}`;
  const address = sanitizeDnValue(input.city || "Riyadh", "Riyadh", 64);

  const workDir = mkdtempSync(join(tmpdir(), "zatca-csr-"));
  const confPath = join(workDir, "csr.cnf");
  const keyPath = join(workDir, "private.pem");
  const csrPath = join(workDir, "taxpayer.csr");

  const opensslConfig = `oid_section = OIDs
[ OIDs ]
certificateTemplateName = 1.3.6.1.4.1.311.20.2

[ req ]
default_bits = 2048
emailAddress = support@kbdaftar.com
req_extensions = v3_req
x509_extensions = v3_ca
prompt = no
default_md = sha256
req_extensions = req_ext
distinguished_name = dn

[ dn ]
C = SA
OU = ${orgUnit}
O = ${orgName}
CN = ${commonName}

[ v3_req ]
basicConstraints = CA:FALSE
keyUsage = digitalSignature, nonRepudiation, keyEncipherment

[ req_ext ]
certificateTemplateName = ASN1:PRINTABLESTRING:${templateName}
subjectAltName = dirName:alt_names

[ alt_names ]
SN = ${serialNumber}
UID = ${vat}
title = 1100
registeredAddress = ${address}
businessCategory = Commercial
`;

  try {
    writeFileSync(confPath, opensslConfig, "utf8");
    execFileSync("openssl", ["ecparam", "-name", "secp256k1", "-genkey", "-noout", "-out", keyPath], {
      stdio: "pipe",
    });
    execFileSync(
      "openssl",
      ["req", "-new", "-sha256", "-key", keyPath, "-extensions", "v3_req", "-config", confPath, "-out", csrPath],
      { stdio: "pipe" }
    );

    const privateKeyPem = readFileSync(keyPath, "utf8");
    const csrPem = readFileSync(csrPath, "utf8");
    const csrBase64 = Buffer.from(csrPem, "utf8").toString("base64");

    return {
      csrBase64,
      csrPem,
      privateKeyPem,
      commonName,
      serialNumber,
      templateName,
    };
  } finally {
    try {
      rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  }
}
