import test from "node:test"
import assert from "node:assert/strict"

import User from "../src/modules/users/user.model.js"

//Build fresh document without saving it to MongoDB
function makeUser(overrides = {}) {
    return new User({
        name: "Test User",
        employeeCode: " qc001 ",
        email: " TEST@PGEL.IN ",
        passwordHash: "test-placeholder",
        designation: "Operator",
        ...overrides,
    });
}

// Test1: Verify automatic normalization.
test("normalizes email and employee code", async () => {
    const user = makeUser();

    await user.validate();

    assert.equal(user.email, "test@pgel.in");
    assert.equal(user.employeeCode, "QC001");
});

//Test2: verify default account setting
test("defaults to an active operator user", () => {
    const user = makeUser();

    assert.equal(user.role, "OPERATIONS");
    assert.equal(user.isActive, true);
});

// check exact field and reason for each failure
async function expectError(field, value, kind) {
  const user = makeUser({ [field]: value });

  await assert.rejects(user.validate(), (error) => {
    // Verify the validation error and its exact reason.
    assert.equal(error.name, "ValidationError");
    assert.equal(error.errors[field]?.kind, kind);

    return true;
  });
}

//Test3: Verify mandatory fields.
test("require all mandatory fields", async() => {
    for( const field of ["name", "employeeCode", "email", "passwordHash", "designation", "role"]) {
        await expectError(field, null, "required");
    }
});

//Test4 : Reject non company email addresses. 
test("rejects external email domains", async () => {
  await expectError(
    "email",
    "test@pgel.in.example",
    "regexp"
  );
});

//Test5: Accept vaild roles and reject unknown roles.
test("accepts all three roles and rejects unknown roles", async() => {
    for(const role of ["SUPER_ADMIN", "MANAGEMENT", "OPERATIONS"]) {
      await makeUser({ role }).validate();
    }

    await expectError("role", "UNKNOWN", "enum");
});

//Test6: Verify password hash protection.
test("excludes passwordHash from default selection and JSON", () => {
    assert.equal(User.schema.path("passwordHash").options.select, false);

    const user = makeUser();

    assert.equal(user.passwordHash, "test-placeholder");

    assert.equal(Object.hasOwn(user.toJSON(), "passwordHash"), false);
});