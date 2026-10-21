import { handleInfraTest } from "../test";

export async function POST() {
  return handleInfraTest();
}
