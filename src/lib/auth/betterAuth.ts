import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@/lib/prisma";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  // Bitoron is phone-first: `phone` is the required, unique identifier on the
  // `User` model (NOT NULL, @unique in schema.prisma), while `email` is
  // optional. Better Auth's email/password flow needs an email-like identifier,
  // so an email-less customer is given an internal sentinel id derived from
  // their phone (see `createPhoneEmail` in lib/auth/validation.ts). For
  // that to round-trip, Better Auth must know about `phone` and persist it.
  user: {
    additionalFields: {
      phone: {
        type: "string",
        required: true,
        unique: true,
        input: true,
        returned: true,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutes cache
    },
  },
});
