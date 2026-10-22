import {PublicLayout} from '@/components/layout/public-layout';
export function SecurityPage(){
 return <PublicLayout><main className="mx-auto max-w-4xl px-6 py-10 space-y-6">
  <h1 className="text-2xl font-semibold">Security And Privacy</h1>
  <section className="border-t pt-4 space-y-2"><h2 className="text-lg font-semibold">Account Access</h2><p className="text-sm">Authentication and credential management use Clerk. Two-factor status is available in account settings.</p></section>
  <section className="border-t pt-4 space-y-2"><h2 className="text-lg font-semibold">Financial Access Controls</h2><p className="text-sm">Organization memberships, roles, branch scope and plan entitlements govern financial access. Audit events and gateway results support review; they are not a compliance certification.</p></section>
  <section className="border-t pt-4 space-y-2"><h2 className="text-lg font-semibold">Deployment Verification</h2><p className="text-sm">TLS, storage encryption, residency, backup retention and availability depend on deployed infrastructure and require independent verification. This page does not attest to a certification or service-level guarantee.</p></section>
 </main></PublicLayout>;
}
