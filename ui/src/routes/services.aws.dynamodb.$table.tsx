import { createFileRoute } from "@tanstack/react-router";
import { TablePage } from "@/services/aws/dynamodb/TablePage";

export const Route = createFileRoute("/services/aws/dynamodb/$table")({ component: TableRoute });

function TableRoute() {
  const { table } = Route.useParams();
  return <TablePage table={table} />;
}
