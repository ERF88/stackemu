import { createFileRoute } from "@tanstack/react-router";
import { BucketPage } from "@/services/aws/s3/BucketPage";

// the router parses `prefix=2024` as a number, so both values are coerced back to text
const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : undefined;

export const Route = createFileRoute("/services/aws/s3/$bucket")({
  validateSearch: (search: Record<string, unknown>): { prefix?: string; key?: string } => ({
    prefix: text(search.prefix) || undefined,
    key: text(search.key) || undefined,
  }),
  component: BucketRoute,
});

function BucketRoute() {
  const { bucket } = Route.useParams();
  const { prefix, key } = Route.useSearch();
  return <BucketPage bucket={bucket} prefix={prefix ?? ""} objectKey={key} />;
}
