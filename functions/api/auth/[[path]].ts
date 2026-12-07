import { handleAuth, type AuthEnv } from "../../../lib/auth/server";
export const onRequest: PagesFunction<AuthEnv> = ({request,env}) => handleAuth(request,env);
