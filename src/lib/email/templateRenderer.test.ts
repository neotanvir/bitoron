import assert from "node:assert";
import { prisma } from "@/lib/prisma";
import { interpolateVariables, renderEmailTemplate } from "./templateRenderer";

/**
 * Unit regression tests for interpolateVariables and renderEmailTemplate fallback engine.
 */
export async function runTemplateRendererUnitTests() {
  console.log("=== EMAIL TEMPLATE RENDERER & INTERPOLATION REGRESSION TESTS ===");

  // Save original DATABASE_URL env
  const origDbUrl = process.env.DATABASE_URL;

  // 1. Basic Token Replacement
  {
    const res = interpolateVariables("Hello {{name}}, welcome to Bitoron!", { name: "Tanvir Ahmad" });
    assert.strictEqual(res, "Hello Tanvir Ahmad, welcome to Bitoron!", "Basic token replacement succeeds");
    console.log("  ✅ PASS: 1. Basic token replacement");
  }

  // 2. Multiple Occurrences of the Same Token
  {
    const res = interpolateVariables("Hi {{name}}, your account name is {{name}}.", { name: "Tanvir" });
    assert.strictEqual(res, "Hi Tanvir, your account name is Tanvir.", "Multiple occurrences replaced");
    console.log("  ✅ PASS: 2. Multiple occurrences of same token");
  }

  // 3. Whitespace Inside Tokens
  {
    const res1 = interpolateVariables("Click {{ name }}", { name: "Tanvir" });
    const res2 = interpolateVariables("Click {{   url   }}", { url: "https://bitoron.bd" });
    assert.strictEqual(res1, "Click Tanvir", "Single space inside token replaced");
    assert.strictEqual(res2, "Click https://bitoron.bd", "Multiple spaces inside token replaced");
    console.log("  ✅ PASS: 3. Whitespace tolerance inside tokens");
  }

  // 4. Missing/Unknown Variables Replaced with Empty String
  {
    const res = interpolateVariables("Hello {{name}}, your code is {{code}}.", { name: "Tanvir" });
    assert.strictEqual(res, "Hello Tanvir, your code is .", "Missing token replaced with empty string without error");
    console.log("  ✅ PASS: 4. Missing tokens safely replaced with empty string");
  }

  // 5. Null and Undefined Variable Values
  {
    const res = interpolateVariables("Name: '{{name}}', Phone: '{{phone}}'", { name: null, phone: undefined });
    assert.strictEqual(res, "Name: '', Phone: ''", "null/undefined variables replaced with empty string");
    console.log("  ✅ PASS: 5. null and undefined variable values handled safely");
  }

  // 6. Empty and Null Template Strings
  {
    assert.strictEqual(interpolateVariables(""), "", "Empty string returns empty string");
    assert.strictEqual(
      interpolateVariables(null as unknown as string),
      "",
      "null template string returns empty string",
    );
    console.log("  ✅ PASS: 6. Empty and null template strings");
  }

  // 7. Active Database Template (DATABASE source)
  {
    process.env.DATABASE_URL = "postgres://mock:5432/mockdb";
    const origFindUnique = prisma.emailTemplate.findUnique;
    prisma.emailTemplate.findUnique = (async () => ({
      key: "test-active",
      subject: "Welcome {{name}}!",
      htmlBody: "<p>Hello {{name}}, click {{url}}</p>",
      textBody: "Hello {{name}}, click {{url}}",
      isActive: true,
    })) as unknown as typeof prisma.emailTemplate.findUnique;

    try {
      const res = await renderEmailTemplate(
        "test-active",
        { name: "Tanvir", url: "https://bitoron.bd/reset" },
        "Fallback Subject",
        "<p>Fallback HTML</p>",
        "Fallback Text",
      );

      assert.strictEqual(res.source, "DATABASE", "Active DB template source is DATABASE");
      assert.strictEqual(res.subject, "Welcome Tanvir!", "DB template subject interpolated");
      assert.strictEqual(res.html, "<p>Hello Tanvir, click https://bitoron.bd/reset</p>", "DB template HTML interpolated");
      assert.strictEqual(res.text, "Hello Tanvir, click https://bitoron.bd/reset", "DB template text interpolated");
      console.log("  ✅ PASS: 7. Active DB template resolution (DATABASE source)");
    } finally {
      prisma.emailTemplate.findUnique = origFindUnique;
      process.env.DATABASE_URL = origDbUrl;
    }
  }

  // 8. Inactive Database Template (FALLBACK source)
  {
    process.env.DATABASE_URL = "postgres://mock:5432/mockdb";
    const origFindUnique = prisma.emailTemplate.findUnique;
    prisma.emailTemplate.findUnique = (async () => ({
      key: "test-inactive",
      subject: "Disabled Subject",
      htmlBody: "<p>Disabled</p>",
      textBody: "Disabled",
      isActive: false,
    })) as unknown as typeof prisma.emailTemplate.findUnique;

    try {
      const res = await renderEmailTemplate(
        "test-inactive",
        { name: "Tanvir" },
        "Fallback Subject",
        "<p>Fallback HTML</p>",
        "Fallback Text",
      );

      assert.strictEqual(res.source, "FALLBACK", "Inactive DB template source is FALLBACK");
      assert.strictEqual(res.subject, "Fallback Subject", "Uses fallback subject");
      assert.strictEqual(res.html, "<p>Fallback HTML</p>", "Uses fallback HTML");
      console.log("  ✅ PASS: 8. Inactive DB template falls back to static template");
    } finally {
      prisma.emailTemplate.findUnique = origFindUnique;
      process.env.DATABASE_URL = origDbUrl;
    }
  }

  // 9. Missing Database Template (FALLBACK source)
  {
    process.env.DATABASE_URL = "postgres://mock:5432/mockdb";
    const origFindUnique = prisma.emailTemplate.findUnique;
    prisma.emailTemplate.findUnique = (async () => null) as unknown as typeof prisma.emailTemplate.findUnique;

    try {
      const res = await renderEmailTemplate(
        "missing-key",
        { name: "Tanvir" },
        "Fallback Subject",
        "<p>Fallback HTML</p>",
        "Fallback Text",
      );

      assert.strictEqual(res.source, "FALLBACK", "Missing DB template key source is FALLBACK");
      assert.strictEqual(res.subject, "Fallback Subject", "Uses fallback subject");
      console.log("  ✅ PASS: 9. Missing DB template key falls back to static template");
    } finally {
      prisma.emailTemplate.findUnique = origFindUnique;
      process.env.DATABASE_URL = origDbUrl;
    }
  }

  // 10. Database Lookup Failure / DB Error (FALLBACK source)
  {
    process.env.DATABASE_URL = "postgres://mock:5432/mockdb";
    const origFindUnique = prisma.emailTemplate.findUnique;
    prisma.emailTemplate.findUnique = (async () => {
      throw new Error("DB Connection Pool Timeout");
    }) as unknown as typeof prisma.emailTemplate.findUnique;

    try {
      const res = await renderEmailTemplate(
        "error-key",
        { name: "Tanvir" },
        "Fallback Subject",
        "<p>Fallback HTML</p>",
        "Fallback Text",
      );

      assert.strictEqual(res.source, "FALLBACK", "DB error source is FALLBACK");
      assert.strictEqual(res.subject, "Fallback Subject", "Uses fallback subject on DB exception");
      console.log("  ✅ PASS: 10. DB lookup failure falls back gracefully");
    } finally {
      prisma.emailTemplate.findUnique = origFindUnique;
      process.env.DATABASE_URL = origDbUrl;
    }
  }

  console.log("✅ ALL TEMPLATE RENDERER & INTERPOLATION TESTS PASSED!\n");
}

if (require.main === module) {
  runTemplateRendererUnitTests().catch((err) => {
    console.error("❌ TEMPLATE RENDERER TEST FAILED:", err);
    process.exit(1);
  });
}
