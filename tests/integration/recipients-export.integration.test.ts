import { beforeEach, describe, expect, it } from "vitest";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { campaignsCol } from "@/server/campaigns/repo";
import { searchTokens } from "@/server/db/investors";
import { emptyStats } from "@/lib/delivery";
import {
  adminRequest,
  clearEmulatorFirestore,
  resetServerModuleCaches,
  seedSendReadySettings,
  sessionHeadersForAdmin,
} from "./helpers";

describe("campaign recipients export", () => {
  const actor = "export.actor@example.com";
  let GET: typeof import("@/app/api/campaigns/[id]/recipients/export/route").GET;
  let LIST: typeof import("@/app/api/campaigns/[id]/recipients/route").GET;

  beforeEach(async () => {
    resetServerModuleCaches();
    await clearEmulatorFirestore();
    await seedSendReadySettings(actor);
    const exportMod = await import("@/app/api/campaigns/[id]/recipients/export/route");
    GET = exportMod.GET;
    const listMod = await import("@/app/api/campaigns/[id]/recipients/route");
    LIST = listMod.GET;
  });

  async function seedCampaign() {
    const ref = campaignsCol().doc();
    await ref.set({
      updateId: "upd-1",
      updateVersion: 1,
      title: "Export Test Update",
      subject: "Hello investors",
      previewText: "",
      sender: { fromName: "IR", fromEmail: "ir@example.com", replyTo: "ir@example.com" },
      audience: { groupIds: [], groupNames: [], allActive: true },
      pdfDelivery: "none",
      snapshotHash: "hash",
      status: "sent",
      approved: true,
      approvedAt: Timestamp.now(),
      stats: { ...emptyStats(), accepted: 2, delivered: 1, bounced: 1 },
      createdBy: actor,
      createdAt: FieldValue.serverTimestamp(),
      approval: { approvedBy: actor, approvedAt: Timestamp.now() },
    });
    const deliveredAt = Timestamp.fromDate(new Date("2026-01-02T12:00:00Z"));
    const bouncedAt = Timestamp.fromDate(new Date("2026-01-02T12:05:00Z"));
    const delivered = {
      firstName: "Dee",
      lastName: "Livered",
      email: "delivered@example.com",
      organization: "Good Fund",
    };
    await ref.collection("recipients").doc("r-delivered").set({
      investorId: "r-delivered",
      email: delivered.email,
      firstName: delivered.firstName,
      lastName: delivered.lastName,
      organization: delivered.organization,
      searchTokens: searchTokens(delivered),
      sortKey: "livered\u0000dee\u0000r-delivered",
      status: "delivered",
      attempts: 1,
      providerMessageId: "msg-1",
      lastError: null,
      queuedAt: Timestamp.fromDate(new Date("2026-01-02T11:00:00Z")),
      acceptedAt: Timestamp.fromDate(new Date("2026-01-02T11:01:00Z")),
      deliveredAt,
      openedAt: Timestamp.fromDate(new Date("2026-01-02T13:00:00Z")),
    });
    const bounced = {
      firstName: "Bo",
      lastName: "Unced",
      email: "bounced@example.com",
      organization: "Bad List",
    };
    await ref.collection("recipients").doc("r-bounced").set({
      investorId: "r-bounced",
      email: bounced.email,
      firstName: bounced.firstName,
      lastName: bounced.lastName,
      organization: bounced.organization,
      searchTokens: searchTokens(bounced),
      sortKey: "unced\u0000bo\u0000r-bounced",
      status: "bounced",
      attempts: 1,
      providerMessageId: "msg-2",
      lastError: "550 mailbox unavailable",
      queuedAt: Timestamp.fromDate(new Date("2026-01-02T11:00:00Z")),
      acceptedAt: Timestamp.fromDate(new Date("2026-01-02T11:01:00Z")),
      bouncedAt,
    });
    return ref.id;
  }

  it("requires auth", async () => {
    const id = await seedCampaign();
    const res = await GET(adminRequest("GET", `/api/campaigns/${id}/recipients/export`), {
      params: Promise.resolve({ id }),
    });
    expect(res.status).toBe(401);
  });

  it("streams CSV for all recipients and filters by status", async () => {
    const id = await seedCampaign();
    const headers = await sessionHeadersForAdmin(actor);

    const all = await GET(adminRequest("GET", `/api/campaigns/${id}/recipients/export`, { headers }), {
      params: Promise.resolve({ id }),
    });
    expect(all.status).toBe(200);
    expect(all.headers.get("content-type")).toMatch(/text\/csv/);
    const csv = await all.text();
    expect(csv).toContain("First name,Last name,Email");
    expect(csv).toContain("delivered@example.com");
    expect(csv).toContain("bounced@example.com");
    expect(csv).toContain("550 mailbox unavailable");

    const filtered = await GET(
      adminRequest("GET", `/api/campaigns/${id}/recipients/export?status=delivered`, { headers }),
      { params: Promise.resolve({ id }) },
    );
    expect(filtered.status).toBe(200);
    const deliveredCsv = await filtered.text();
    expect(deliveredCsv).toContain("delivered@example.com");
    expect(deliveredCsv).not.toContain("bounced@example.com");
    expect(filtered.headers.get("content-disposition")).toMatch(/delivered/);
  });

  it("lists and exports recipients matching investor search", async () => {
    const id = await seedCampaign();
    const headers = await sessionHeadersForAdmin(actor);

    const list = await LIST(adminRequest("GET", `/api/campaigns/${id}/recipients?q=good`, { headers }), {
      params: Promise.resolve({ id }),
    });
    expect(list.status).toBe(200);
    const body = (await list.json()) as { items: { email: string }[] };
    expect(body.items.map((r) => r.email)).toEqual(["delivered@example.com"]);

    const exported = await GET(adminRequest("GET", `/api/campaigns/${id}/recipients/export?q=good`, { headers }), {
      params: Promise.resolve({ id }),
    });
    expect(exported.status).toBe(200);
    const csv = await exported.text();
    expect(csv).toContain("delivered@example.com");
    expect(csv).not.toContain("bounced@example.com");
  });

  it("filters export by engagement=opened", async () => {
    const id = await seedCampaign();
    const headers = await sessionHeadersForAdmin(actor);
    const res = await GET(
      adminRequest("GET", `/api/campaigns/${id}/recipients/export?engagement=opened`, { headers }),
      { params: Promise.resolve({ id }) },
    );
    expect(res.status).toBe(200);
    const csv = await res.text();
    expect(csv).toContain("delivered@example.com");
    expect(csv).not.toContain("bounced@example.com");
  });
});
