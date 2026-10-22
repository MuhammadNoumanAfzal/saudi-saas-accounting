import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { createHash, createSign, randomUUID } from "node:crypto";
import { generateZatcaTlvQrCode } from "./zatca";
import {exactDecimal,formatDecimal,scaledDecimal} from './zatcaDecimal';

type ZatcaParty = {
  name: string;
  vatNumber?: string | null;
  crNumber?: string | null;
  buildingNumber?: string | null;
  streetName?: string | null;
  district?: string | null;
  city?: string | null;
  postalCode?: string | null;
  country?: string | null;
};

type ZatcaInvoiceLine = {
  id?: string | null;
  description: string;
  quantity: string | number;
  unitPrice: string | number;
  discountAmount?: string | number | null;
  taxRate?: string | number | null;
  taxAmount: string | number;
  lineTotal: string | number;
};

type ZatcaInvoiceInput = {
  id?: string | null;
  invoiceNumber: string;
  invoiceType: string;
  originalInvoiceType?: string | null;
  billingReference?: string | null;
  adjustmentReason?: string | null;
  issueDate: Date | string;
  currency?: string | null;
  subtotal: string | number;
  discountAmount?: string | number | null;
  taxAmount: string | number;
  totalAmount: string | number;
  seller: ZatcaParty;
  buyer: ZatcaParty;
  lines: ZatcaInvoiceLine[];
  previousInvoiceHash?: string | null;
  invoiceCounterValue?: string | number | null;
};

export type SignedZatcaInvoicePayload = {
  invoiceHash: string;
  uuid: string;
  invoice: string;
  signedXml: string;
  qrCode: string;
  signature: string;
  canonicalXml: string;
};

const xmlEscape = (value: unknown) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&apos;");

const money = (value: unknown) => exactDecimal(value??0,2);
const qty = (value: unknown) => exactDecimal(value??1,4);

const dateParts = (value: Date | string) => {
  const date = value instanceof Date ? value : new Date(value);
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return {
    date: safe.toISOString().slice(0, 10),
    time: safe.toISOString().slice(11, 19),
    timestamp: safe.toISOString(),
  };
};

const canonicalizeXml = (xml: string) => xml
  .replace(/^\uFEFF/, "")
  .replace(/<\?xml[^>]*>/i, "")
  .replace(/\r\n/g, "\n")
  .replace(/>\s+</g, "><")
  .replace(/\s{2,}/g, " ")
  .trim();

const zatcaHashableXml = (xml: string) => canonicalizeXml(xml)
  .replace(/<ext:UBLExtensions[\s\S]*?<\/ext:UBLExtensions>/g, "")
  .replace(/<cac:Signature[\s\S]*?<\/cac:Signature>/g, "")
  .replace(/<cac:AdditionalDocumentReference><cbc:ID>QR<\/cbc:ID>[\s\S]*?<\/cac:AdditionalDocumentReference>/g, "");

const isUuid = (value?: string | null) => Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));

export function privateKeyFromEnv() {
  const inline = process.env.ZATCA_PRIVATE_KEY_PEM?.trim();
  if (inline) return inline.replace(/\\n/g, "\n");

  const ref = process.env.ZATCA_PRIVATE_KEY_REF?.trim();
  if (!ref) throw new Error("ZATCA private key is missing. Add ZATCA_PRIVATE_KEY_PEM or ZATCA_PRIVATE_KEY_REF.");

  const candidates = [
    isAbsolute(ref) ? ref : resolve(process.cwd(), ref),
    isAbsolute(ref) ? ref : resolve(process.cwd(), "..", "..", ref),
    isAbsolute(ref) ? ref : resolve(process.cwd(), "..", "..", "..", ref),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error(`ZATCA private key file was not found: ${ref}`);
  return readFileSync(found, "utf8");
}

function invoiceTypeCode(invoiceType: string, originalInvoiceType?: string | null) {
  const type = String(invoiceType).toUpperCase();
  return { code: type === 'CREDIT_NOTE' ? '381' : type === 'DEBIT_NOTE' ? '383' : '388',
    name: (originalInvoiceType || type) === 'SIMPLIFIED' ? '0200000' : '0100000' };
}

function partyXml(tagName: "AccountingSupplierParty" | "AccountingCustomerParty", party: ZatcaParty) {
  return `<cac:${tagName}><cac:Party>${party.crNumber ? `<cac:PartyIdentification><cbc:ID schemeID="CRN">${xmlEscape(party.crNumber)}</cbc:ID></cac:PartyIdentification>` : ""}<cac:PostalAddress><cbc:StreetName>${xmlEscape(party.streetName || "Not provided")}</cbc:StreetName><cbc:BuildingNumber>${xmlEscape(party.buildingNumber || "0000")}</cbc:BuildingNumber><cbc:CitySubdivisionName>${xmlEscape(party.district || party.city || "Not provided")}</cbc:CitySubdivisionName><cbc:CityName>${xmlEscape(party.city || "Riyadh")}</cbc:CityName><cbc:PostalZone>${xmlEscape(party.postalCode || "00000")}</cbc:PostalZone><cac:Country><cbc:IdentificationCode>${xmlEscape(party.country || "SA")}</cbc:IdentificationCode></cac:Country></cac:PostalAddress>${party.vatNumber ? `<cac:PartyTaxScheme><cbc:CompanyID>${xmlEscape(party.vatNumber)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : ""}<cac:PartyLegalEntity><cbc:RegistrationName>${xmlEscape(party.name)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:${tagName}>`;
}

function lineXml(line: ZatcaInvoiceLine, index: number, currency: string) {
  const taxRate = money(line.taxRate ?? 15);
  const taxAmount = money(line.taxAmount);
  const lineTotal = money(line.lineTotal);
  const lineSubTotal = formatDecimal(scaledDecimal(line.lineTotal,2)-scaledDecimal(line.taxAmount,2),2);
  return `<cac:InvoiceLine><cbc:ID>${index + 1}</cbc:ID><cbc:InvoicedQuantity unitCode="PCE">${qty(line.quantity)}</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="${xmlEscape(currency)}">${lineSubTotal}</cbc:LineExtensionAmount><cac:TaxTotal><cbc:TaxAmount currencyID="${xmlEscape(currency)}">${taxAmount}</cbc:TaxAmount><cbc:RoundingAmount currencyID="${xmlEscape(currency)}">${lineTotal}</cbc:RoundingAmount></cac:TaxTotal><cac:Item><cbc:Name>${xmlEscape(line.description)}</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>${taxRate}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount currencyID="${xmlEscape(currency)}">${money(line.unitPrice)}</cbc:PriceAmount>${Number(line.discountAmount || 0) > 0 ? `<cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:Amount currencyID="${xmlEscape(currency)}">${money(line.discountAmount)}</cbc:Amount></cac:AllowanceCharge>` : ""}</cac:Price></cac:InvoiceLine>`;
}

function buildUnsignedInvoiceXml(input: ZatcaInvoiceInput, uuid: string, qrCode: string) {
  const currency = input.currency || "SAR";
  const { date, time } = dateParts(input.issueDate);
  const type = invoiceTypeCode(input.invoiceType, input.originalInvoiceType);
  const billingReference = input.billingReference ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${xmlEscape(input.billingReference)}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>` : '';
  const paymentMeans = input.adjustmentReason ? `<cac:PaymentMeans><cbc:PaymentMeansCode>30</cbc:PaymentMeansCode><cbc:InstructionNote>${xmlEscape(input.adjustmentReason)}</cbc:InstructionNote></cac:PaymentMeans>` : '';
  const pih = input.previousInvoiceHash || "NWZlY2ViNjZmZmM4NmUzOGgxZDYzYTFhZjJlZjcxYzE=";
  const icv = input.invoiceCounterValue || 1;

  return `<?xml version="1.0" encoding="UTF-8"?><Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"><cbc:ProfileID>reporting:1.0</cbc:ProfileID><cbc:ID>${xmlEscape(input.invoiceNumber)}</cbc:ID><cbc:UUID>${xmlEscape(uuid)}</cbc:UUID><cbc:IssueDate>${date}</cbc:IssueDate><cbc:IssueTime>${time}</cbc:IssueTime><cbc:InvoiceTypeCode name="${type.name}">${type.code}</cbc:InvoiceTypeCode><cbc:DocumentCurrencyCode>${xmlEscape(currency)}</cbc:DocumentCurrencyCode><cbc:TaxCurrencyCode>${xmlEscape(currency)}</cbc:TaxCurrencyCode>${billingReference}<cac:AdditionalDocumentReference><cbc:ID>ICV</cbc:ID><cbc:UUID>${xmlEscape(icv)}</cbc:UUID></cac:AdditionalDocumentReference><cac:AdditionalDocumentReference><cbc:ID>PIH</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${xmlEscape(pih)}</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference><cac:AdditionalDocumentReference><cbc:ID>QR</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${xmlEscape(qrCode)}</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>${partyXml("AccountingSupplierParty", input.seller)}${partyXml("AccountingCustomerParty", input.buyer)}<cac:Delivery><cbc:ActualDeliveryDate>${date}</cbc:ActualDeliveryDate></cac:Delivery>${paymentMeans}<cac:TaxTotal><cbc:TaxAmount currencyID="${xmlEscape(currency)}">${money(input.taxAmount)}</cbc:TaxAmount></cac:TaxTotal><cac:TaxTotal><cbc:TaxAmount currencyID="${xmlEscape(currency)}">${money(input.taxAmount)}</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="${xmlEscape(currency)}">${money(input.subtotal)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="${xmlEscape(currency)}">${money(input.taxAmount)}</cbc:TaxAmount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>15.00</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal><cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="${xmlEscape(currency)}">${money(input.subtotal)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="${xmlEscape(currency)}">${money(input.subtotal)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="${xmlEscape(currency)}">${money(input.totalAmount)}</cbc:TaxInclusiveAmount><cbc:AllowanceTotalAmount currencyID="${xmlEscape(currency)}">${money(input.discountAmount || 0)}</cbc:AllowanceTotalAmount><cbc:PayableAmount currencyID="${xmlEscape(currency)}">${money(input.totalAmount)}</cbc:PayableAmount></cac:LegalMonetaryTotal>${input.lines.map((line, index) => lineXml(line, index, currency)).join("")}</Invoice>`;
}

function addSignatureExtension(unsignedXml: string, signature: string, invoiceHash: string) {
  const extension = `<ext:UBLExtensions><ext:UBLExtension><ext:ExtensionURI>urn:oasis:names:specification:ubl:dsig:enveloped:xades</ext:ExtensionURI><ext:ExtensionContent><Signature xmlns="http://www.w3.org/2000/09/xmldsig#"><SignedInfo><CanonicalizationMethod Algorithm="http://www.w3.org/2006/12/xml-c14n11"/><SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256"/><Reference URI=""><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><DigestValue>${xmlEscape(invoiceHash)}</DigestValue></Reference></SignedInfo><SignatureValue>${xmlEscape(signature)}</SignatureValue><KeyInfo><KeyName>ZATCA secp256k1 device key</KeyName></KeyInfo></Signature></ext:ExtensionContent></ext:UBLExtension></ext:UBLExtensions>`;
  return unsignedXml.replace(/<Invoice([^>]*)>/, `<Invoice$1>${extension}`);
}

export function buildSignedZatcaInvoice(input: ZatcaInvoiceInput): SignedZatcaInvoicePayload {
  if (['CREDIT_NOTE', 'DEBIT_NOTE'].includes(input.invoiceType) && (!input.billingReference || !input.adjustmentReason?.trim())) {
    throw new Error('Credit/debit notes require an original invoice reference and adjustment reason.');
  }
  if (!input.lines.length) throw new Error("Invoice must have at least one line before ZATCA signing.");
  if (!input.seller.vatNumber) throw new Error("Seller VAT number is required for ZATCA signing.");
  if (String(input.invoiceType).toUpperCase() === "STANDARD" && !input.buyer.vatNumber) {
    throw new Error("Buyer VAT number is required for standard B2B ZATCA invoices.");
  }

  const uuid = isUuid(input.id) ? String(input.id) : randomUUID();
  const { timestamp } = dateParts(input.issueDate);
  const qrCode = generateZatcaTlvQrCode({
    sellerName: input.seller.name,
    vatNumber: input.seller.vatNumber || "",
    timestamp,
    totalAmount: money(input.totalAmount),
    taxAmount: money(input.taxAmount),
  });

  const unsignedXml = buildUnsignedInvoiceXml(input, uuid, qrCode);
  const canonicalXml = zatcaHashableXml(unsignedXml);
  const invoiceHash = createHash("sha256").update(canonicalXml, "utf8").digest("base64");
  const signer = createSign("sha256");
  signer.update(canonicalXml);
  signer.end();
  const signature = signer.sign(privateKeyFromEnv()).toString("base64");
  const signedXml = addSignatureExtension(unsignedXml, signature, invoiceHash);

  return {
    invoiceHash,
    uuid,
    invoice: Buffer.from(signedXml, "utf8").toString("base64"),
    signedXml,
    qrCode,
    signature,
    canonicalXml,
  };
}
