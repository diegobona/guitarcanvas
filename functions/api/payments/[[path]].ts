import { handlePayments, type PaymentEnv } from "../../../lib/payments/server";

export const onRequest: PagesFunction<PaymentEnv> = ({ request, env }) => handlePayments(request, env);
