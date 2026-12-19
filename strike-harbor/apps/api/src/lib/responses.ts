import type { FastifyReply } from "fastify";
import type { ApiResponse } from "@strike-harbor/shared";

/** Kirim envelope sukses: { success: true, data }. */
export function ok<T>(reply: FastifyReply, data: T, statusCode = 200): FastifyReply {
  const body: ApiResponse<T> = { success: true, data };
  return reply.code(statusCode).send(body);
}

/** Kirim envelope error: { success: false, error: { code, message } }. */
export function fail(
  reply: FastifyReply,
  statusCode: number,
  code: string,
  message: string,
): FastifyReply {
  const body: ApiResponse<never> = { success: false, error: { code, message } };
  return reply.code(statusCode).send(body);
}

/** Stub rapi untuk endpoint yang belum diimplementasikan (501). */
export function notImplemented(reply: FastifyReply, feature: string): FastifyReply {
  return fail(reply, 501, "NOT_IMPLEMENTED", `${feature} belum diimplementasikan`);
}
