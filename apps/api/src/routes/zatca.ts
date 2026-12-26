import { Router, type IRouter } from "express";
import { and, desc, eq, ilike, or,sql } from "drizzle-orm";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import {
  businessPartiesTable,
  db,
  invoiceItemsTable,
  invoicesTable,
  organizationBranchesTable,
  organizationsTable,
  zatcaCredentialsTable,
  zatcaSubmissionLogsTable,
  type ZatcaCredential,
} from "@workspace/db";
import { requireAuthentication } from "../middlewares/auth";
import { requireModule } from "../middlewares/moduleEntitlement";
import { writeAuditLog } from "../lib/audit";
import { buildSignedZatcaInvoice } from "../lib/zatcaSigner";
import {buildSignedPayloadForInvoice,loadOrganizationContext,sellerFromContext} from '../lib/zatcaInvoicePayload';
import {baseUrlFor,joinUrl,encryptSecret,decryptSecret,zatcaRequest,encryptionKey} from '../lib/zatcaGateway';
import { generateZatcaCsr } from '../lib/zatcaCsr';
import {pool} from '@workspace/db';
import {getActiveBranchId} from '../lib/branchScope';
import {isUuid} from '../lib/partyStatement';
import {submissionError} from '../lib/zatcaCertificate';
import {checkedEnvironment,enqueueSubmissions,processSubmission,recoverSubmission,submissionPreflight,submissionRoles} from '../lib/zatcaSubmission';

const router: IRouter = Router();
router.use(requireAuthentication);
router.use("/organizations/:organizationId", requireModule("zatca", ['/zatca']));

type ZatcaEnvMode = "sandbox" | "simulation" | "production";
type CredentialType = "compliance" | "production";
type SubmissionType = "COMPLIANCE_TEST" | "CLEARANCE" | "REPORTING";

type ZatcaHttpError = Error & { statusCode?: number; details?: unknown; userMessage?: string };

const getOrgId = (req: any) => String(req.params.organizationId);
const getInvoiceId = (req: any) => String(req.params.invoiceId);
const actorId = (res: any) => res.locals.partyUser?.id as string | undefined;

const normalizeEnvMode = (value?: unknown): ZatcaEnvMode => {
  const normalized = String(value || process.env.ZATCA_ENV || "simulation").toLowerCase();
  if (normalized === "production") return "production";
  if (normalized === "sandbox" || normalized === "developer-portal") return "sandbox";
  return "simulation";
};


const pathFor = (key: string, fallback: string) => process.env[key] || fallback;
const complianceCsidPath = () => pathFor("ZATCA_COMPLIANCE_CSID_PATH", "/compliance");
const complianceInvoicePath = () => pathFor("ZATCA_COMPLIANCE_INVOICE_PATH", "/compliance/invoices");
const productionCsidPath = () => pathFor("ZATCA_PRODUCTION_CSID_PATH", "/production/csids");
const productionRenewalPath = () => pathFor("ZATCA_PRODUCTION_CSID_RENEWAL_PATH", "/production/csids/renewal");
const clearancePath = () => pathFor("ZATCA_CLEARANCE_PATH", "/invoices/clearance/single");
const reportingPath = () => pathFor("ZATCA_REPORTING_PATH", "/invoices/reporting/single");


const hasCsr = () => Boolean(process.env.ZATCA_CSR_BASE64);
const hasEncryptionKey = () => Boolean(process.env.ZATCA_SECRET_ENCRYPTION_KEY);


const maskCredential = (credential: ZatcaCredential) => ({
  id: credential.id,
  environment: credential.environment,
  credentialType: credential.credentialType,
  status: credential.status,
  vatNumber: credential.vatNumber,
  companyName: credential.companyName,
  requestId: credential.requestId,
  hasBinarySecurityToken: Boolean(credential.binarySecurityTokenEncrypted),
  hasSecret: Boolean(credential.secretEncrypted),
  hasCertificate: Boolean(credential.certificateEncrypted),
  issuedAt: credential.issuedAt,
  expiresAt: credential.expiresAt,
  lastUsedAt: credential.lastUsedAt,
  createdAt: credential.createdAt,
  updatedAt: credential.updatedAt,
});


async function getCredential(organizationId: string, envMode: ZatcaEnvMode, credentialType: CredentialType, vatNumber?: string | null) {
  const rows = await db
    .select()
    .from(zatcaCredentialsTable)
    .where(
      and(
        eq(zatcaCredentialsTable.organizationId, organizationId),
        eq(zatcaCredentialsTable.environment, envMode),
        eq(zatcaCredentialsTable.credentialType, credentialType),
        eq(zatcaCredentialsTable.status, "ACTIVE"),
        ...(vatNumber ? [eq(zatcaCredentialsTable.vatNumber, vatNumber)] : []),
      ),
    )
    .orderBy(desc(zatcaCredentialsTable.issuedAt), desc(zatcaCredentialsTable.createdAt))
    .limit(1);
  return rows[0] || null;
}

async function saveCredential(input: {
  organizationId: string;
  envMode: ZatcaEnvMode;
  credentialType: CredentialType;
  vatNumber?: string | null;
  companyName?: string | null;
  data: Record<string, any>;
  userId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const values = {
    organizationId: input.organizationId,
    environment: input.envMode,
    credentialType: input.credentialType,
    status: "ACTIVE",
    vatNumber: input.vatNumber || null,
    companyName: input.companyName || null,
    requestId: String(input.data.requestID || input.data.requestId || input.data.request_id || "") || null,
    binarySecurityTokenEncrypted: encryptSecret(input.data.binarySecurityToken || input.data.binary_security_token),
    secretEncrypted: encryptSecret(input.data.secret),
    certificateEncrypted: encryptSecret(input.data.certificate || input.data.cert || input.data.pem),
    privateKeyRef: process.env.ZATCA_PRIVATE_KEY_REF || (process.env.ZATCA_PRIVATE_KEY_PEM ? "ZATCA_PRIVATE_KEY_PEM" : null),
    issuedAt: new Date(),
    expiresAt: input.data.expiryDate ? new Date(input.data.expiryDate) : null,
    lastUsedAt: new Date(),
    metadata: input.metadata || {},
    createdByUserId: input.userId || null,
    updatedAt: new Date(),
  };

  const saved = await db
    .insert(zatcaCredentialsTable)
    .values(values)
    .onConflictDoUpdate({
      target: [zatcaCredentialsTable.organizationId, zatcaCredentialsTable.environment, zatcaCredentialsTable.credentialType],
      set: values,
    })
    .returning();
  return saved[0];
}

const requireSignedInvoicePayload = (body: any) => {
  const invoiceHash = String(body?.invoiceHash || body?.invoice_hash || "").trim();
  const uuid = String(body?.uuid || "").trim();
  const invoice = String(body?.invoice || body?.signedInvoiceBase64 || body?.signedXmlBase64 || "").trim();
  if (!invoiceHash || !uuid || !invoice) {
    const error = new Error("Missing signed invoice payload") as ZatcaHttpError;
    error.statusCode = 400;
    error.userMessage = "Provide invoiceHash, uuid, and base64 signed XML invoice before submitting to ZATCA.";
    throw error;
  }
  return { invoiceHash, uuid, invoice };
};


async function buildSignedComplianceSample(
  organizationId: string,
  options?: { invoiceType?: string; originalInvoiceType?: string | null; counter?: number }
) {
  const context = await loadOrganizationContext(organizationId);
  const seller = sellerFromContext(context);
  const invoiceType = options?.invoiceType || (seller.vatNumber ? "STANDARD" : "SIMPLIFIED");
  const originalInvoiceType = options?.originalInvoiceType ?? null;
  const isNote = invoiceType === "CREDIT_NOTE" || invoiceType === "DEBIT_NOTE";
  const isStandard = invoiceType === "STANDARD" || originalInvoiceType === "STANDARD";
  const counter = options?.counter || 1;
  return buildSignedZatcaInvoice({
    id: randomUUID(),
    invoiceNumber: `ZATCA-COMP-${Date.now()}-${counter}`,
    invoiceType,
    originalInvoiceType,
    billingReference: isNote ? "ZATCA-COMP-REF-001" : null,
    adjustmentReason: isNote ? "Compliance verification adjustment" : null,
    issueDate: new Date(),
    currency: "SAR",
    subtotal: "100.00",
    discountAmount: "0.00",
    taxAmount: "15.00",
    totalAmount: "115.00",
    seller,
    buyer: {
      name: "ZATCA Compliance Buyer",
      vatNumber: isStandard ? "399999999800003" : null,
      crNumber: "1010123456",
      buildingNumber: "1234",
      streetName: "King Fahd Rd",
      district: "Al Olaya",
      city: "Riyadh",
      postalCode: "12211",
      country: "SA",
    },
    lines: [{ description: "ZATCA compliance test service", quantity: "1.0000", unitPrice: "100.00", taxRate: "15.00", taxAmount: "15.00", lineTotal: "115.00" }],
    invoiceCounterValue: counter,
  });
}

function hasManualSignedPayload(body: any) {
  return Boolean(String(body?.invoiceHash || body?.invoice_hash || "").trim() && String(body?.uuid || "").trim() && String(body?.invoice || body?.signedInvoiceBase64 || body?.signedXmlBase64 || "").trim());
}

async function resolveSignedInvoicePayload(organizationId: string, body: any, invoiceId?: string) {
  if (hasManualSignedPayload(body)) return requireSignedInvoicePayload(body);
  const requestedInvoiceId = invoiceId || String(body?.invoiceId || "").trim();
  if (requestedInvoiceId) {
    const signed = await buildSignedPayloadForInvoice(organizationId, requestedInvoiceId);
    return { invoiceHash: signed.invoiceHash, uuid: signed.uuid, invoice: signed.invoice, generated: true, qrCode: signed.qrCode };
  }
  const signed = await buildSignedComplianceSample(organizationId);
  return { invoiceHash: signed.invoiceHash, uuid: signed.uuid, invoice: signed.invoice, generated: true, qrCode: signed.qrCode };
}
const statusFromZatcaResponse = (data: any, submissionType: SubmissionType) => {
  const zatcaStatus = data?.clearanceStatus || data?.reportingStatus || data?.validationResults?.status || data?.status || null;
  const text = String(zatcaStatus || "").toUpperCase();
  if (text.includes("REJECT") || text.includes("ERROR") || text.includes("INVALID")) return { status: "REJECTED", zatcaStatus };
  if (text.includes("WARN")) return { status: "ACCEPTED_WITH_WARNINGS", zatcaStatus };
  if (submissionType === "COMPLIANCE_TEST") return { status: "ACCEPTED", zatcaStatus: zatcaStatus || "COMPLIANCE_SUBMITTED" };
  return { status: "ACCEPTED", zatcaStatus: zatcaStatus || "SUBMITTED" };
};

const zatcaValidationSummary = (details: any) => {
  const errors = details?.validationResults?.errorMessages || details?.errors || [];
  const warnings = details?.validationResults?.warningMessages || [];
  const firstError = Array.isArray(errors) ? errors[0] : null;
  const firstWarning = Array.isArray(warnings) ? warnings[0] : null;
  const first = firstError || firstWarning;
  if (!first) return null;
  const code = first.code ? `${first.code}: ` : "";
  return `${code}${first.message || first.status || "ZATCA validation failed"}`;
};

const handleZatcaError = (res: any, error: ZatcaHttpError, fallback: string) => {
  const summary = zatcaValidationSummary(error.details);
  const detailsObj = error.details && typeof error.details === "object" ? (error.details as any) : null;
  const gatewayMsg =
    detailsObj?.message ||
    detailsObj?.dispositionMessage ||
    (Array.isArray(detailsObj?.errors) && detailsObj.errors.length > 0
      ? detailsObj.errors.map((e: any) => e?.message || e?.code || String(e)).join(" · ")
      : null);
  res.status(error.statusCode || 500).json({
    error: summary || gatewayMsg || error.userMessage || fallback,
    code: error.statusCode || 500,
    details: process.env.NODE_ENV === "production" ? undefined : error.details || error.message,
  });
};

router.get("/organizations/:organizationId/zatca/status", async (req, res) => {
  const organizationId = getOrgId(req);
  const credentials = await db
    .select()
    .from(zatcaCredentialsTable)
    .where(eq(zatcaCredentialsTable.organizationId, organizationId))
    .orderBy(desc(zatcaCredentialsTable.updatedAt));

  const envMode = normalizeEnvMode(req.query.envMode);
  const activeCompliance = credentials.find((credential) => credential.environment === envMode && credential.credentialType === "compliance" && credential.status === "ACTIVE");
  const activeProduction = credentials.find((credential) => credential.environment === envMode && credential.credentialType === "production" && credential.status === "ACTIVE");
  const [latestComplianceTest] = await db
    .select()
    .from(zatcaSubmissionLogsTable)
    .where(and(
      eq(zatcaSubmissionLogsTable.organizationId, organizationId),
      eq(zatcaSubmissionLogsTable.environment, envMode),
      eq(zatcaSubmissionLogsTable.submissionType, "COMPLIANCE_TEST"),
    ))
    .orderBy(desc(zatcaSubmissionLogsTable.submittedAt))
    .limit(1);
  const complianceTestPassed = latestComplianceTest?.status === "ACCEPTED" || latestComplianceTest?.status === "ACCEPTED_WITH_WARNINGS";

  res.json({
    configured: hasCsr() && hasEncryptionKey(),
    hasCsr: hasCsr(),
    hasEncryptionKey: hasEncryptionKey(),
    envMode,
    csidActive: Boolean(activeCompliance || activeProduction),
    complianceCsidActive: Boolean(activeCompliance),
    productionCsidActive: Boolean(activeProduction),
    complianceTestPassed,
    latestComplianceTestStatus: latestComplianceTest?.status || null,
    productionReady: Boolean(activeProduction && complianceTestPassed),
    credentials: credentials.map(maskCredential),
    endpoints: {
      baseUrl: baseUrlFor(envMode),
      compliance: complianceCsidPath(),
      production: productionCsidPath(),
      reporting: reportingPath(),
      clearance: clearancePath(),
    },
  });
});

router.post("/organizations/:organizationId/zatca/onboard", async (req, res) => {
  try {
    const organizationId = getOrgId(req);
    const envMode = normalizeEnvMode(req.body?.envMode);
    const otpCode = String(req.body?.otpCode || "").trim();
    const vatNumber = String(req.body?.vatNumber || "").trim();
    const companyName = String(req.body?.companyName || "").trim();

    if (!/^\d{6}$/.test(otpCode)) {
      res.status(400).json({ error: "Enter the valid 6-digit OTP generated from the ZATCA Fatoora portal." });
      return;
    }
    if (!/^3\d{13}3$/.test(vatNumber)) {
      res.status(400).json({ error: "Enter a valid 15-digit Saudi VAT number (starting and ending with 3)." });
      return;
    }
    encryptionKey();

    let csrBase64 = "";
    let csrMeta: Record<string, unknown> = {};
    try {
      const generated = generateZatcaCsr({
        envMode,
        vatNumber,
        companyName: companyName || "KB Daftar Organization",
        organizationId,
      });
      csrBase64 = generated.csrBase64;
      csrMeta = {
        csrSource: "dynamic",
        commonName: generated.commonName,
        serialNumber: generated.serialNumber,
        templateName: generated.templateName,
        privateKeyEncrypted: encryptSecret(generated.privateKeyPem),
      };
    } catch (csrError: any) {
      if (hasCsr()) {
        csrBase64 = String(process.env.ZATCA_CSR_BASE64 || "").trim();
        csrMeta = { csrSource: "env_fallback", csrGenerationError: csrError?.message };
      } else {
        res.status(503).json({
          error: `Could not generate ZATCA CSR: ${csrError?.message || "OpenSSL unavailable"}`,
        });
        return;
      }
    }

    const { endpoint, data } = await zatcaRequest({
      envMode,
      path: complianceCsidPath(),
      headers: { OTP: otpCode },
      body: { csr: csrBase64 },
    });

    const credential = await saveCredential({
      organizationId,
      envMode,
      credentialType: "compliance",
      vatNumber,
      companyName,
      data,
      userId: actorId(res),
      metadata: { endpoint, ...csrMeta },
    });

    await writeAuditLog({
      req,
      organizationId,
      userId: actorId(res),
      action: "zatca.compliance_csid_issued",
      entityType: "zatca_credential",
      entityId: credential.id,
      newValues: { envMode, requestId: credential.requestId, vatNumber, companyName },
    });

    res.json({ success: true, message: "ZATCA compliance CSID issued and stored securely.", certificate: maskCredential(credential) });
  } catch (error: any) {
    handleZatcaError(res, error, "Could not issue the ZATCA compliance CSID.");
  }
});

router.post("/organizations/:organizationId/zatca/production-csid", async (req, res) => {
  try {
    const organizationId = getOrgId(req);
    const envMode = normalizeEnvMode(req.body?.envMode);
    const renewal = Boolean(req.body?.renewal);
    const complianceCredential = await getCredential(organizationId, envMode, "compliance");
    if (!complianceCredential) {
      res.status(409).json({ error: "Issue a compliance CSID before requesting a production CSID." });
      return;
    }

    const complianceRequestId = String(req.body?.complianceRequestId || complianceCredential.requestId || "").trim();
    if (!complianceRequestId) {
      res.status(400).json({ error: "Compliance request id is required before production CSID issuance." });
      return;
    }

    // Automatically run all 6 ZATCA Phase 2 compliance check documents (Standard + Simplified: Invoice, Credit Note, Debit Note)
    // before requesting Production CSID, unless this is a renewal.
    if (!renewal) {
      const complianceCases: Array<{ invoiceType: string; originalInvoiceType: string | null }> = [
        { invoiceType: "STANDARD", originalInvoiceType: null },
        { invoiceType: "CREDIT_NOTE", originalInvoiceType: "STANDARD" },
        { invoiceType: "DEBIT_NOTE", originalInvoiceType: "STANDARD" },
        { invoiceType: "SIMPLIFIED", originalInvoiceType: null },
        { invoiceType: "CREDIT_NOTE", originalInvoiceType: "SIMPLIFIED" },
        { invoiceType: "DEBIT_NOTE", originalInvoiceType: "SIMPLIFIED" },
      ];
      for (let i = 0; i < complianceCases.length; i++) {
        const c = complianceCases[i];
        try {
          const sample = await buildSignedComplianceSample(organizationId, {
            invoiceType: c.invoiceType,
            originalInvoiceType: c.originalInvoiceType,
            counter: i + 1,
          });
          await zatcaRequest({
            envMode,
            path: complianceInvoicePath(),
            authCredential: complianceCredential,
            body: { invoiceHash: sample.invoiceHash, uuid: sample.uuid, invoice: sample.invoice },
            rawResponse: true,
          });
        } catch {
          // continue running remaining compliance cases
        }
      }
    }

    const { endpoint, data } = await zatcaRequest({
      envMode,
      path: renewal ? productionRenewalPath() : productionCsidPath(),
      authCredential: complianceCredential,
      body: {
        compliance_request_id: /^\d+$/.test(complianceRequestId)
          ? Number(complianceRequestId)
          : complianceRequestId,
      },
    });

    const complianceMeta = (complianceCredential.metadata && typeof complianceCredential.metadata === "object"
      ? complianceCredential.metadata
      : {}) as Record<string, unknown>;
    const credential = await saveCredential({
      organizationId,
      envMode,
      credentialType: "production",
      vatNumber: complianceCredential.vatNumber,
      companyName: complianceCredential.companyName,
      data,
      userId: actorId(res),
      metadata: {
        endpoint,
        renewal,
        complianceRequestId,
        ...(complianceMeta.privateKeyEncrypted ? { privateKeyEncrypted: complianceMeta.privateKeyEncrypted } : {}),
      },
    });

    await writeAuditLog({
      req,
      organizationId,
      userId: actorId(res),
      action: renewal ? "zatca.production_csid_renewed" : "zatca.production_csid_issued",
      entityType: "zatca_credential",
      entityId: credential.id,
      newValues: { envMode, requestId: credential.requestId, renewal },
    });

    res.json({ success: true, message: "ZATCA production CSID stored securely.", certificate: maskCredential(credential) });
  } catch (error: any) {
    handleZatcaError(res, error, "Could not issue the ZATCA production CSID.");
  }
});

router.post("/organizations/:organizationId/zatca/compliance-test", async (req, res) => {
  const organizationId = getOrgId(req);
  const envMode = normalizeEnvMode(req.body?.envMode);
  let logId: string | null = null;

  try {
    const credential = await getCredential(organizationId, envMode, "compliance");
    if (!credential) {
      res.status(409).json({ error: "Issue a compliance CSID before running ZATCA compliance tests." });
      return;
    }
    const payload = await resolveSignedInvoicePayload(organizationId, req.body);
    const endpoint = joinUrl(baseUrlFor(envMode), complianceInvoicePath());
    const log = await db
      .insert(zatcaSubmissionLogsTable)
      .values({
        organizationId,
        environment: envMode,
        submissionType: "COMPLIANCE_TEST",
        endpoint,
        status: "PENDING",
        uuid: payload.uuid,
        invoiceHash: payload.invoiceHash,
        requestPayload: { invoiceHash: payload.invoiceHash, uuid: payload.uuid, invoiceBytes: payload.invoice.length },
        submittedByUserId: actorId(res) || null,
      })
      .returning();
    logId = log[0].id;

    const { httpStatus, data } = await zatcaRequest({
      envMode,
      path: complianceInvoicePath(),
      authCredential: credential,
      body: payload,
    });
    const result = statusFromZatcaResponse(data, "COMPLIANCE_TEST");

    await db
      .update(zatcaSubmissionLogsTable)
      .set({ ...result, responsePayload: data, httpStatus: String(httpStatus), updatedAt: new Date() })
      .where(eq(zatcaSubmissionLogsTable.id, logId));
    await db.update(zatcaCredentialsTable).set({ lastUsedAt: new Date(), updatedAt: new Date() }).where(eq(zatcaCredentialsTable.id, credential.id));

    await writeAuditLog({
      req,
      organizationId,
      userId: actorId(res),
      action: "zatca.compliance_invoice_tested",
      entityType: "zatca_submission",
      entityId: logId,
      newValues: { envMode, status: result.status, zatcaStatus: result.zatcaStatus },
    });

    res.json({ success: true, status: result.status, zatcaStatus: result.zatcaStatus, response: data, submissionId: logId });
  } catch (error: any) {
    if (logId) {
      await db
        .update(zatcaSubmissionLogsTable)
        .set({ status: "FAILED", errorMessage: error.userMessage || error.message, httpStatus: String(error.statusCode || 500), responsePayload: (error.details as any) || null, updatedAt: new Date() })
        .where(eq(zatcaSubmissionLogsTable.id, logId));
    }
    handleZatcaError(res, error, "ZATCA compliance test could not be completed.");
  }
});

const submitInvoiceToZatca = async (req: any, res: any) => {
 try{
  const org=getOrgId(req),invoice=getInvoiceId(req),actor=actorId(res);
  if(!isUuid(org)||!isUuid(invoice)||!actor)throw submissionError('Valid invoice and organization IDs are required.',400);
  if(!submissionRoles.includes(res.locals.partyMembership?.role))throw submissionError('Your role cannot submit invoices.',403);
  const branch=await getActiveBranchId(req,res,org),env=checkedEnvironment(req.body?.envMode??process.env.ZATCA_ENV??'simulation');
  let item=(await pool.query('select * from zatca_submission_items where organization_id=$1 and invoice_id=$2 and environment=$3 and branch_id is not distinct from $4::uuid',[org,invoice,env,branch])).rows[0];
  if(!item){
   const current=await submissionPreflight(org,branch,invoice,env,actor,'SINGLE');
   if(req.body?.submissionType&&req.body.submissionType!==current.type)throw submissionError('Submission type must match the original invoice type.',400);
   const key=createHash('sha256').update('zatca-single:'+invoice+':'+env).digest('hex').slice(0,32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5');
   await enqueueSubmissions(org,branch,env,actor,[invoice],key,'SINGLE');
   item=(await pool.query('select * from zatca_submission_items where organization_id=$1 and invoice_id=$2 and environment=$3',[org,invoice,env])).rows[0];
  }
  if(['QUEUED','READY','RETRY','RECEIVED'].includes(item.state))await processSubmission(item.id);
  item=(await pool.query('select * from zatca_submission_items where id=$1',[item.id])).rows[0];
  const accepted=item.state==='ACCEPTED',warnings=item.response_payload?.validationResults?.warningMessages?.length;
  const result={success:accepted,status:accepted?(warnings?'ACCEPTED_WITH_WARNINGS':'ACCEPTED'):item.state,submissionType:item.submission_type,
   zatcaStatus:item.response_payload?.clearanceStatus||item.response_payload?.reportingStatus||item.state,response:item.response_payload,submissionId:item.log_id,jobId:item.job_id,itemId:item.id};
  if(['REJECTED','BLOCKED','UNCERTAIN'].includes(item.state))return res.status(item.state==='REJECTED'?400:409).json({...result,error:item.last_error||'Review submission history before retrying.',details:item.response_payload});
  res.status(accepted?200:202).json(result);
 }catch(error){handleZatcaError(res,error as any,'Invoice submission could not complete. Check its history before retrying.');}
};

router.post("/organizations/:organizationId/zatca/compliance-sample", async (req, res) => {
  try {
    const signed = await buildSignedComplianceSample(getOrgId(req));
    res.json({
      invoiceHash: signed.invoiceHash,
      uuid: signed.uuid,
      invoice: signed.invoice,
      signedXml: signed.signedXml,
      qrCode: signed.qrCode,
    });
  } catch (error: any) {
    handleZatcaError(res, error, "Could not generate the ZATCA compliance sample invoice.");
  }
});

router.get("/organizations/:organizationId/zatca/invoices/:invoiceId/signed-payload", async (req, res) => {
  try {
    const org=getOrgId(req),invoiceId=getInvoiceId(req);
    if(!isUuid(org)||!isUuid(invoiceId))throw submissionError('Invalid invoice/organization ID.',400);
    const branch=await getActiveBranchId(req,res,org),env=checkedEnvironment(req.query.envMode??process.env.ZATCA_ENV??'simulation');
    const invoice=await pool.query('select id from invoices where id=$1 and organization_id=$2 and branch_id is not distinct from $3::uuid',[invoiceId,org,branch]);
    if(!invoice.rows.length)throw submissionError('Invoice not found in this branch.',404);
    const saved=(await pool.query('select signed_payload,cleared_xml,qr_code,state from zatca_submission_items where organization_id=$1 and invoice_id=$2 and environment=$3',[org,invoiceId,env])).rows[0];
    if(saved?.signed_payload){
      const xml=saved.state==='ACCEPTED'&&saved.cleared_xml?saved.cleared_xml:saved.signed_payload.invoice;
      if(!xml)throw submissionError('Historical acceptance has no stored original XML. Do not regenerate accepted evidence.');
      return void res.json({...saved.signed_payload,signedXml:Buffer.from(xml,'base64').toString('utf8'),qrCode:saved.qr_code,state:saved.state});
    }
    const signed = await buildSignedPayloadForInvoice(getOrgId(req), getInvoiceId(req));
    res.json({
      invoiceHash: signed.invoiceHash,
      uuid: signed.uuid,
      invoice: signed.invoice,
      signedXml: signed.signedXml,
      qrCode: signed.qrCode,
    });
  } catch (error: any) {
    handleZatcaError(res, error, "Could not generate signed ZATCA invoice XML.");
  }
});
router.post("/organizations/:organizationId/zatca/invoices/:invoiceId/submit", submitInvoiceToZatca);
router.post('/organizations/:organizationId/zatca/invoices/:invoiceId/retry',async(req,res)=>{
 try{
  const org=getOrgId(req),invoice=getInvoiceId(req),role=res.locals.partyMembership?.role,actor=actorId(res);
  if(!isUuid(org)||!isUuid(invoice)||!actor)throw submissionError('Invalid invoice/organization ID.',400);
  if(!submissionRoles.includes(role))throw submissionError('Your role cannot retry submissions.',403);
  const branch=await getActiveBranchId(req,res,org),env=checkedEnvironment(req.body?.envMode);
  const item=(await pool.query('select i.id,j.mode from zatca_submission_items i join zatca_submission_jobs j on j.id=i.job_id where i.organization_id=$1 and i.invoice_id=$2 and i.environment=$3 and i.branch_id is not distinct from $4::uuid',[org,invoice,env,branch])).rows[0];
  if(!item)throw submissionError('Submission history not found.',404);
  if(item.mode!=='SINGLE')throw submissionError('Use the Premium bulk job recovery screen for this invoice.');
  res.json(await recoverSubmission(org,branch,item.id,actor,req.body?.action,req.body?.reason,req.body?.acknowledge===true,role));
 }catch(error){handleZatcaError(res,error as any,'Retry could not complete. Review submission history.');}
});

router.post("/organizations/:organizationId/zatca/invoices/:invoiceId/clearance", async (req: any, res: any) => {
  req.body = { ...(req.body || {}), submissionType: "CLEARANCE" };
  await submitInvoiceToZatca(req, res);
});

router.get("/organizations/:organizationId/zatca/submissions", async (req, res) => {
  const organizationId = getOrgId(req);
  const limit = Math.min(Number(req.query.limit || 50), 100);
  if(!Number.isInteger(limit)||limit<1)return void res.status(400).json({error:'Limit must be between 1 and 100.'});
  const branch=await getActiveBranchId(req,res,organizationId);
  const status = String(req.query.status || "").trim().toUpperCase();
  const submissionType = String(req.query.submissionType || "").trim().toUpperCase();
  const search = String(req.query.search || "").trim();
  const conditions: any[] = [eq(zatcaSubmissionLogsTable.organizationId, organizationId)];
  if(req.query.envMode)conditions.push(eq(zatcaSubmissionLogsTable.environment,checkedEnvironment(req.query.envMode)));
  conditions.push(sql`(${zatcaSubmissionLogsTable.invoiceId} is null or exists(select 1 from invoices i where i.id=${zatcaSubmissionLogsTable.invoiceId} and i.organization_id=${organizationId}::uuid and i.branch_id is not distinct from ${branch}::uuid))`);
  if (status) conditions.push(eq(zatcaSubmissionLogsTable.status, status));
  if (submissionType) conditions.push(eq(zatcaSubmissionLogsTable.submissionType, submissionType));
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(or(
      ilike(zatcaSubmissionLogsTable.uuid, pattern),
      ilike(zatcaSubmissionLogsTable.invoiceHash, pattern),
      ilike(zatcaSubmissionLogsTable.zatcaStatus, pattern),
      ilike(zatcaSubmissionLogsTable.errorMessage, pattern),
    ));
  }
  const logs = await db
    .select()
    .from(zatcaSubmissionLogsTable)
    .where(and(...conditions))
    .orderBy(desc(zatcaSubmissionLogsTable.submittedAt))
    .limit(limit);
  res.json({ submissions: logs });
});

export default router;
