import { api, unwrap } from "@/lib/api/client";
import { scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/** Helps someone with an email sign in, on the server: the invitation again, or a link to choose a new password (spec section 10.1). */
export const sendSignInEmail = (schoolId: ID, userId: ID, invited: boolean) => ({
  label: invited ? "Send invitation again" : "Email a reset link",
  send: async () => {
    const { data } = await unwrap(api.POST("/v1/users/{user}/sign-in-email", { params: { path: { user: userId } }, headers: scope(schoolId) }));
    return data.sent === "invitation" ? "Invitation sent" : "Password reset link sent";
  },
});
