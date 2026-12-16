import { bulkCommand } from "@/lib/prototype/bulk";

export function POST(request: Request) {
  return bulkCommand(request, false);
}
