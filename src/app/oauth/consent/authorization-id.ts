import { z } from "zod";

/** Supabase's authorization ids are short opaque strings; anything else is refused. */
export const authorizationIdSchema = z.string().regex(/^[\w-]{1,200}$/);
