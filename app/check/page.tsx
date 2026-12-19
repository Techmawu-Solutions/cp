import { PageHeader } from "@/components/common/page-header";
import { CheckForm } from "@/components/certificates/document-check";

/** Typing the code printed on a report card or certificate (spec section 38.5). */
export default function CheckPage() {
  return (
    <>
      <PageHeader title="Check a document" description="Type the code printed beside the QR code on a report card or certificate to see whether it is genuine." />
      <CheckForm />
    </>
  );
}
