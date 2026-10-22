export * from "./domain-events";
export * from "./plan-access";
export * from "./manual-journal";
export * from "./organization-settings";
export * from "./organization-profile-validation";

export type ModuleKey =
  | "finance"
  | "sales"
  | "purchases"
  | "catalog"
  | "accounting"
  | "reports"
  | "zatca"
  | "inventory"
  | "banking"
  | "users"
  | "branches"
  | "fleet"
  | "projects"
  | "assets"
  | "intelligence"
  | "automate";
export type ModuleStatus = "AVAILABLE" | "COMING_SOON" | "BETA" | "DISABLED";

export type NexusModuleDefinition = {
  key: ModuleKey;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  category: "business" | "intelligence" | "automation";
  icon: string;
  route: string;
  status: ModuleStatus;
  sortOrder: number;
  dependencies: ModuleKey[];
  availableForActivation: boolean;
  features: readonly string[];
};

export const MODULE_REGISTRY: readonly NexusModuleDefinition[] = [
  {
    key: "finance",
    name: "Finance Workspace",
    nameAr: "مساحة المالية",
    description: "Core finance shell and executive overview.",
    descriptionAr: "واجهة المالية الأساسية ولوحة النظرة العامة.",
    category: "business",
    icon: "wallet-cards",
    route: "/finance",
    status: "AVAILABLE",
    sortOrder: 5,
    dependencies: [],
    availableForActivation: true,
    features: ["dashboard", "workspace"],
  },
  {
    key: "sales",
    name: "Sales",
    nameAr: "المبيعات",
    description: "Customers, quotations, sales invoices, receipts, and receivables.",
    descriptionAr: "العملاء وعروض الأسعار وفواتير البيع والتحصيلات والذمم المدينة.",
    category: "business",
    icon: "wallet-cards",
    route: "/finance/customers",
    status: "AVAILABLE",
    sortOrder: 10,
    dependencies: ["finance"],
    availableForActivation: true,
    features: ["customers", "quotations", "invoices"],
  },
  {
    key: "purchases",
    name: "Purchases",
    nameAr: "المشتريات",
    description: "Suppliers, purchase bills, expenses, payments, and payables.",
    descriptionAr: "الموردون وفواتير الشراء والمصروفات والمدفوعات والذمم الدائنة.",
    category: "business",
    icon: "truck",
    route: "/finance/suppliers",
    status: "AVAILABLE",
    sortOrder: 20,
    dependencies: ["finance"],
    availableForActivation: true,
    features: ["suppliers", "bills", "expenses"],
  },
  {
    key: "catalog",
    name: "Catalog",
    nameAr: "الكتالوج",
    description: "Products, services, prices, VAT categories, and units.",
    descriptionAr: "المنتجات والخدمات والأسعار وفئات الضريبة ووحدات القياس.",
    category: "business",
    icon: "boxes",
    route: "/finance/items",
    status: "AVAILABLE",
    sortOrder: 30,
    dependencies: ["finance"],
    availableForActivation: true,
    features: ["products", "services", "pricing"],
  },
  {
    key: "accounting",
    name: "Accounting",
    nameAr: "المحاسبة",
    description: "Chart of accounts, journals, ledgers, posting, and trial balance.",
    descriptionAr: "شجرة الحسابات والقيود والدفاتر والترحيل وميزان المراجعة.",
    category: "business",
    icon: "briefcase-business",
    route: "/accounting/accounts",
    status: "AVAILABLE",
    sortOrder: 40,
    dependencies: ["finance"],
    availableForActivation: true,
    features: ["coa", "journals", "trial-balance"],
  },
  {
    key: "reports",
    name: "Reports",
    nameAr: "التقارير",
    description: "P&L, balance sheet, VAT return, ledgers, and statements.",
    descriptionAr: "الأرباح والخسائر والميزانية وإقرار الضريبة والدفاتر والكشوف.",
    category: "business",
    icon: "brain-circuit",
    route: "/reports/profit-and-loss",
    status: "AVAILABLE",
    sortOrder: 50,
    dependencies: ["finance"],
    availableForActivation: true,
    features: ["financial-reports", "statements", "vat-return"],
  },
  {
    key: "zatca",
    name: "ZATCA",
    nameAr: "الزكاة والضريبة والجمارك",
    description: "ZATCA onboarding, e-invoice compliance, XML, and clearance workflows.",
    descriptionAr: "الربط مع زاتكا والامتثال للفوترة الإلكترونية وملفات XML والإرسال.",
    category: "business",
    icon: "workflow",
    route: "/settings/zatca",
    status: "AVAILABLE",
    sortOrder: 60,
    dependencies: ["finance", "sales"],
    availableForActivation: true,
    features: ["zatca-onboarding", "xml", "clearance"],
  },
  {
    key: "inventory",
    name: "Inventory",
    nameAr: "المخزون",
    description: "Stock movements, valuation, purchase-to-stock, and COGS.",
    descriptionAr: "حركات المخزون والتقييم والشراء للمخزون وتكلفة البضاعة المباعة.",
    category: "business",
    icon: "boxes",
    route: "/finance/items",
    status: "BETA",
    sortOrder: 70,
    dependencies: ["finance", "catalog", "purchases"],
    availableForActivation: true,
    features: ["stock", "valuation", "cogs"],
  },
  {
    key: "banking",
    name: "Banking",
    nameAr: "البنوك",
    description: "Bank accounts, cash accounts, reconciliation, and payment matching.",
    descriptionAr: "الحسابات البنكية والنقدية والمطابقة وتسوية المدفوعات.",
    category: "business",
    icon: "wallet-cards",
    route: "/accounting/banking",
    status: "AVAILABLE",
    sortOrder: 80,
    dependencies: ["finance", "accounting"],
    availableForActivation: true,
    features: ["bank-accounts", "reconciliation", "matching"],
  },
  {
    key: "users",
    name: "Users & Roles",
    nameAr: "المستخدمون والأدوار",
    description: "User invitations, owner approval, roles, and permissions.",
    descriptionAr: "دعوات المستخدمين وموافقة المالك والأدوار والصلاحيات.",
    category: "business",
    icon: "workflow",
    route: "/settings/users",
    status: "AVAILABLE",
    sortOrder: 90,
    dependencies: ["finance"],
    availableForActivation: true,
    features: ["users", "roles", "permissions"],
  },
  {
    key: "branches",
    name: "Branches",
    nameAr: "الفروع",
    description: "Multi-branch records, branch switching, and branch-scoped access.",
    descriptionAr: "إدارة الفروع وتبديل الفرع ونطاق الوصول حسب الفرع.",
    category: "business",
    icon: "workflow",
    route: "/settings/branches",
    status: "AVAILABLE",
    sortOrder: 100,
    dependencies: ["finance"],
    availableForActivation: true,
    features: ["branches", "branch-scope"],
  },
  {
    key: "fleet",
    name: "Nexus Fleet",
    nameAr: "نكسس إدارة الأسطول",
    description: "Connected fleet operations and mobility.",
    descriptionAr: "عمليات الأسطول والتنقل المترابطة.",
    category: "business",
    icon: "truck",
    route: "/fleet",
    status: "COMING_SOON",
    sortOrder: 200,
    dependencies: [],
    availableForActivation: false,
    features: [],
  },
  {
    key: "projects",
    name: "Nexus Projects",
    nameAr: "نكسس المشاريع",
    description: "Projects, delivery, and commercial control.",
    descriptionAr: "إدارة المشاريع والتسليم والرقابة التجارية.",
    category: "business",
    icon: "briefcase-business",
    route: "/projects",
    status: "COMING_SOON",
    sortOrder: 210,
    dependencies: [],
    availableForActivation: false,
    features: [],
  },
  {
    key: "assets",
    name: "Nexus Assets",
    nameAr: "نكسس الأصول",
    description: "Shared asset lifecycle and location context.",
    descriptionAr: "دورة حياة الأصول وسياق المواقع المشترك.",
    category: "business",
    icon: "boxes",
    route: "/assets",
    status: "COMING_SOON",
    sortOrder: 220,
    dependencies: [],
    availableForActivation: false,
    features: [],
  },
  {
    key: "intelligence",
    name: "Nexus Intelligence",
    nameAr: "نكسس التحليلات الذكية",
    description: "Cross-platform operational intelligence.",
    descriptionAr: "تحليلات تشغيلية ذكية عبر المنصة.",
    category: "intelligence",
    icon: "brain-circuit",
    route: "/intelligence",
    status: "COMING_SOON",
    sortOrder: 230,
    dependencies: [],
    availableForActivation: false,
    features: [],
  },
  {
    key: "automate",
    name: "Nexus Automate",
    nameAr: "نكسس الأتمتة",
    description: "Connected workflows and business automation.",
    descriptionAr: "مسارات عمل مترابطة وأتمتة للأعمال.",
    category: "automation",
    icon: "workflow",
    route: "/automate",
    status: "COMING_SOON",
    sortOrder: 240,
    dependencies: [],
    availableForActivation: false,
    features: [],
  },
] as const;

export const INTEGRATION_REGISTRY = [
  "zatca",
  "gps-telematics",
  "video-management",
  "ai-video-analytics",
  "maps",
  "sms",
  "email",
  "payment-gateways",
  "banks",
  "erp-apis",
  "government-platforms",
] as const;

export function getModuleDefinition(key: string) {
  return MODULE_REGISTRY.find((module) => module.key === key);
}

export function isModuleKey(value: string): value is ModuleKey {
  return MODULE_REGISTRY.some((module) => module.key === value);
}
export { catalogDocumentTax } from './catalog-tax';
