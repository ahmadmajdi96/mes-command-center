// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createUser, testDb } from "./db";

let db: PGlite;
let viewer = "";
let outsider = "";
let administrator = "";
let globalViewer = "";
let expiredViewer = "";

const catalog = ["roles", "role_permissions", "permissions"] as const;
const hierarchy = ["organizations", "sites", "areas"] as const;
const labels: Record<string, string> = { roles: "roles", role_permissions: "role permission assignments", permissions: "permissions", organizations: "companies", sites: "sites", areas: "plant areas", profiles: "profiles", user_roles: "personal role assignments" };
const hierarchyIds = { organizations: "QA-ORG-OTHER", sites: "QA-SITE-OTHER", areas: "QA-AREA-OTHER" };
const ownHierarchyIds = { organizations: "QA-ORG-OWN", sites: "QA-SITE-OWN", areas: "QA-AREA-OWN" };

async function visible(userId: string | null, table: string, column: string, value: string) {
  const result = await asUser(db, userId, (tx) => tx.query(`select ${column} from public.${table} where ${column}=$1`, [value]));
  return result.rows;
}

describe("People can only read identity, access and plant records permitted by their roles", () => {
  beforeAll(async () => {
    db = await testDb();
    viewer = await createUser(db, "viewer@example.test");
    outsider = await createUser(db, "outsider@example.test");
    administrator = await createUser(db, "administrator@example.test");
    globalViewer = await createUser(db, "global-viewer@example.test");
    expiredViewer = await createUser(db, "expired-viewer@example.test");
    // Fixture writes run as the database owner. Suppress unrelated audit notifications
    // during seeding only; restore all triggers before exercising real RLS policies.
    await db.exec("set session_replication_role = replica");
    try {
      await db.exec(`
        insert into public.organizations(id,name) values ('QA-ORG-OWN','Own test company'),('QA-ORG-OTHER','Other test company');
        insert into public.sites(id,organization_id,name,code) values ('QA-SITE-OWN','QA-ORG-OWN','Own site','QAOWN'),('QA-SITE-OTHER','QA-ORG-OTHER','Other site','QAOTHER');
        insert into public.areas(id,site_id,name) values ('QA-AREA-OWN','QA-SITE-OWN','Own area'),('QA-AREA-OTHER','QA-SITE-OTHER','Other area');
        insert into public.roles(key,label) values ('qa_viewer','Test viewer'),('qa_unused','Unused test role'),('qa_expired','Expired test role');
        insert into public.permissions(key,description) values ('qa.read','Test read'),('qa.unused','Unused test permission'),('qa.expired','Expired test permission');
        insert into public.role_permissions(role_key,permission_key) values ('qa_viewer','qa.read'),('qa_unused','qa.unused'),('qa_expired','qa.expired');
      `);
      await db.query(`insert into public.user_role_grants(user_id,role_key,scope_kind,scope_id,effective_to) values
        ($1,'qa_viewer','org','QA-ORG-OWN',null),
        ($1,'qa_expired','org','QA-ORG-OWN',now()-interval '1 hour'),
        ($2,'platform_admin','global',null,null),
        ($3,'qa_viewer','global',null,null),
        ($4,'qa_viewer','org','QA-ORG-OWN',now()-interval '1 hour')`, [viewer, administrator, globalViewer, expiredViewer]);
      await db.query("insert into public.user_roles(user_id,role) values ($1,'viewer'),($2,'viewer')", [viewer, outsider]);
    } finally { await db.exec("set session_replication_role = origin"); }
  }, 120000);
  afterAll(async () => { if (db) await db.close(); });
  it("A signed-in person cannot read another person's profile", async () => {
    const result = await asUser(db, viewer, (tx) => tx.query("select id from public.profiles where id=$1", [outsider]));
    expect(result.rows).toEqual([]);
  });
  it("A person can read their own profile", async () => {
    expect(await visible(viewer, "profiles", "id", viewer)).toEqual([{ id: viewer }]);
  });
  it("An access administrator can read another person's profile", async () => {
    expect(await visible(administrator, "profiles", "id", outsider)).toEqual([{ id: outsider }]);
  });
  it("A person cannot read another person's legacy roles", async () => {
    expect(await visible(viewer, "user_roles", "user_id", outsider)).toEqual([]);
  });
  it("A person can read their own legacy roles", async () => {
    expect(await visible(viewer, "user_roles", "user_id", viewer)).toEqual([{ user_id: viewer }]);
  });
  it("An access administrator can read other people's legacy roles", async () => {
    expect(await visible(administrator, "user_roles", "user_id", outsider)).toEqual([{ user_id: outsider }]);
  });
  for (const table of catalog) {
    const key = table === "role_permissions" ? "role_key" : "key";
    const unused = table === "permissions" ? "qa.unused" : "qa_unused";
    const own = table === "permissions" ? "qa.read" : "qa_viewer";
    const expired = table === "permissions" ? "qa.expired" : "qa_expired";
    it(`A viewer cannot read unassigned ${labels[table]}`, async () => {
      expect(await visible(viewer, table, key, unused)).toEqual([]);
    });
    it(`A viewer can read their active ${labels[table]}`, async () => {
      expect(await visible(viewer, table, key, own)).toEqual([{ [key]: own }]);
    });
    it(`A viewer cannot read expired ${labels[table]}`, async () => {
      expect(await visible(viewer, table, key, expired)).toEqual([]);
    });
    it(`An access administrator can read all ${labels[table]}`, async () => {
      expect(await visible(administrator, table, key, unused)).toEqual([{ [key]: unused }]);
    });
  }
  for (const table of hierarchy) {
    it(`A company viewer cannot read another company's ${labels[table]}`, async () => {
      expect(await visible(viewer, table, "id", hierarchyIds[table])).toEqual([]);
    });
    it(`A company viewer can read their own company's ${labels[table]}`, async () => {
      const id = ownHierarchyIds[table];
      expect(await visible(viewer, table, "id", id)).toEqual([{ id }]);
    });
    it(`A global viewer retains access to all ${labels[table]}`, async () => {
      const id = hierarchyIds[table];
      expect(await visible(globalViewer, table, "id", id)).toEqual([{ id }]);
    });
    it(`A platform administrator retains access to all ${labels[table]}`, async () => {
      const id = hierarchyIds[table];
      expect(await visible(administrator, table, "id", id)).toEqual([{ id }]);
    });
    it(`An expired company grant cannot read ${labels[table]}`, async () => {
      expect(await visible(expiredViewer, table, "id", ownHierarchyIds[table])).toEqual([]);
    });
    it(`A person with no assignments cannot read ${labels[table]}`, async () => {
      expect(await visible(outsider, table, "id", ownHierarchyIds[table])).toEqual([]);
    });
  }
  for (const table of [...catalog, ...hierarchy, "profiles", "user_roles"]) {
    it(`A signed-out visitor cannot read ${labels[table]}`, async () => {
      const result = await asUser(db, null, (tx) => tx.query(`select * from public.${table}`));
      expect(result.rows).toEqual([]);
    });
  }
});